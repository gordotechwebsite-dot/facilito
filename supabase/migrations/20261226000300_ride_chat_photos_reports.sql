-- Facilito · Fotos en el chat del viaje y reporte de la conversación al equipo.
-- Las fotos viven en el bucket privado `ride-chat` con rutas `<ride_id>/<user_id>-<archivo>`:
-- solo el pasajero y el conductor del viaje (y el administrador) pueden verlas.

-- 1. Mensajes con foto ----------------------------------------------------------------------------

alter table public.ride_messages
  add column image_path text,
  drop constraint ride_messages_body_check,
  add constraint ride_messages_body_check
    check (char_length(body) <= 500 and (char_length(body) >= 1 or image_path is not null)),
  add constraint ride_messages_image_path_check
    check (image_path is null or image_path like ride_id::text || '/%');

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('ride-chat', 'ride-chat', false, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'image/heic'])
on conflict (id) do nothing;

create function private.try_uuid(p_value text)
returns uuid
language plpgsql
immutable
set search_path = ''
as $$
begin
  return p_value::uuid;
exception when others then
  return null;
end;
$$;

-- Sube solo quien participa en un viaje con el chat abierto, y siempre dentro de su propio prefijo.
create function private.ride_chat_can_upload(p_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.rides r
    where r.id = private.try_uuid((storage.foldername(p_name))[1])
      and (select auth.uid()) in (r.passenger_id, r.driver_id)
      and private.ride_chat_writable(r)
      and storage.filename(p_name) like (select auth.uid())::text || '-%'
  );
$$;

grant execute on function private.try_uuid(text) to authenticated;
grant execute on function private.ride_chat_can_upload(text) to authenticated;

create policy "Chat del viaje: los participantes suben fotos"
on storage.objects for insert
to authenticated
with check (bucket_id = 'ride-chat' and private.ride_chat_can_upload(name));

create policy "Chat del viaje: los participantes y el admin ven las fotos"
on storage.objects for select
to authenticated
using (
  bucket_id = 'ride-chat'
  and ((select private.is_admin())
       or private.is_ride_participant(private.try_uuid((storage.foldername(name))[1])))
);

create function public.send_ride_photo(p_ride_id uuid, p_path text)
returns public.ride_messages
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ride public.rides;
  v_msg public.ride_messages;
  v_to uuid;
  v_name text;
begin
  select * into v_ride from public.rides
  where id = p_ride_id and (select auth.uid()) in (passenger_id, driver_id);
  if not found or not private.ride_chat_writable(v_ride) then
    raise exception 'Este chat está archivado' using errcode = 'P0001';
  end if;

  if p_path is null
     or p_path not like p_ride_id::text || '/' || (select auth.uid())::text || '-%'
     or not exists (
       select 1 from storage.objects o
       where o.bucket_id = 'ride-chat' and o.name = p_path
         and o.owner_id = (select auth.uid())::text
     ) then
    raise exception 'La foto no se subió correctamente' using errcode = '22023';
  end if;

  insert into public.ride_messages (ride_id, sender_id, body, image_path)
  values (p_ride_id, (select auth.uid()), '', p_path)
  returning * into v_msg;

  insert into public.ride_chat_reads (ride_id, user_id, last_read_at)
  values (p_ride_id, (select auth.uid()), v_msg.created_at)
  on conflict (ride_id, user_id) do update set last_read_at = excluded.last_read_at;

  v_to := case when v_ride.passenger_id = (select auth.uid()) then v_ride.driver_id else v_ride.passenger_id end;
  select initcap(split_part(trim(full_name), ' ', 1)) into v_name from public.profiles where id = (select auth.uid());
  perform private.send_push(v_to, coalesce(v_name, 'Facilito'), 'Te envió una foto',
    jsonb_build_object('ride_id', p_ride_id, 'kind', 'chat'));

  return v_msg;
end;
$$;

-- 2. Reporte de la conversación ------------------------------------------------------------------

alter table public.rides
  add column chat_reported_at timestamptz,
  add column chat_reported_by uuid references public.profiles (id) on delete set null;

create or replace function private.rides_clear_chat_on_insert()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not private.is_privileged() then
    new.chat_reopened_at := null;
    new.chat_reopened_by := null;
    new.chat_reopen_reason := null;
    new.chat_reported_at := null;
    new.chat_reported_by := null;
  end if;
  return new;
end;
$$;

-- Cualquiera de los dos puede reportar la conversación, incluso archivada; el equipo la ve en el panel.
create function public.report_ride_chat(p_ride_id uuid)
returns public.rides
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ride public.rides;
begin
  update public.rides r
  set chat_reported_at = coalesce(r.chat_reported_at, now()),
      chat_reported_by = coalesce(r.chat_reported_by, (select auth.uid()))
  where r.id = p_ride_id
    and r.driver_id is not null
    and (select auth.uid()) in (r.passenger_id, r.driver_id)
  returning * into v_ride;

  if not found then
    raise exception 'No se pudo reportar esta conversación' using errcode = 'P0001';
  end if;

  insert into public.ride_messages (ride_id, sender_id, body, is_system)
  values (p_ride_id, (select auth.uid()), 'Conversación reportada al equipo de Facilito', true);

  return v_ride;
end;
$$;

-- 3. La lista de chats muestra "Foto" cuando el último mensaje no tiene texto ---------------------

create or replace function public.get_my_chats(p_limit integer default 50)
returns table (
  ride_id uuid,
  other_name text,
  my_role text,
  ride_status public.ride_status,
  origin_address text,
  dest_address text,
  ride_created_at timestamptz,
  last_body text,
  last_at timestamptz,
  unread integer,
  writable boolean,
  can_reopen boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select r.id,
         initcap(split_part(trim(o.full_name), ' ', 1)),
         case when r.driver_id = (select auth.uid()) then 'driver' else 'passenger' end,
         r.status, r.origin_address, r.dest_address, r.created_at,
         coalesce(nullif(last.body, ''), 'Foto'), last.created_at,
         (select count(*)::int from public.ride_messages m
          where m.ride_id = r.id and m.sender_id is distinct from (select auth.uid())
            and m.created_at > coalesce(rd.last_read_at, '-infinity')),
         private.ride_chat_writable(r),
         r.chat_reopened_at is null and private.ride_ended_at(r) > now() - interval '7 days'
  from public.rides r
  join public.profiles o
    on o.id = case when r.driver_id = (select auth.uid()) then r.passenger_id else r.driver_id end
  left join public.ride_chat_reads rd on rd.ride_id = r.id and rd.user_id = (select auth.uid())
  cross join lateral (
    select m.body, m.created_at from public.ride_messages m
    where m.ride_id = r.id order by m.created_at desc limit 1
  ) last
  where (select auth.uid()) in (r.passenger_id, r.driver_id)
  order by last.created_at desc
  limit least(greatest(coalesce(p_limit, 50), 1), 100);
$$;

revoke execute on function public.send_ride_photo(uuid, text) from public, anon;
revoke execute on function public.report_ride_chat(uuid) from public, anon;
grant execute on function public.send_ride_photo(uuid, text) to authenticated;
grant execute on function public.report_ride_chat(uuid) to authenticated;
