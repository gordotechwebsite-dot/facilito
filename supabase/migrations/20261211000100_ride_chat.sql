-- Facilito · Chat entre pasajero y conductor.
-- Se escribe desde que se asigna el conductor hasta que el viaje termina o se cancela; después queda
-- archivado (solo lectura). Dentro de los 7 días siguientes cualquiera de los dos puede reanudarlo por
-- un problema. El administrador puede leer todas las conversaciones desde el panel.

create type public.ride_chat_issue as enum ('forgotten_item', 'payment', 'behavior', 'other');

alter table public.rides
  add column chat_reopened_at timestamptz,
  add column chat_reopened_by uuid references public.profiles (id) on delete set null,
  add column chat_reopen_reason public.ride_chat_issue;

create table public.ride_messages (
  id uuid primary key default gen_random_uuid(),
  ride_id uuid not null references public.rides (id) on delete cascade,
  sender_id uuid references public.profiles (id) on delete set null,
  body text not null check (char_length(body) between 1 and 500),
  is_system boolean not null default false,
  created_at timestamptz not null default now()
);

comment on table public.ride_messages is 'Mensajes del chat del viaje. Solo se crean con send_ride_message y reopen_ride_chat.';

create index ride_messages_ride_idx on public.ride_messages (ride_id, created_at);

create table public.ride_chat_reads (
  ride_id uuid not null references public.rides (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  last_read_at timestamptz not null default now(),
  primary key (ride_id, user_id)
);

alter table public.ride_messages enable row level security;
alter table public.ride_chat_reads enable row level security;

create function private.is_ride_participant(p_ride_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.rides r
    where r.id = p_ride_id
      and r.driver_id is not null
      and (select auth.uid()) in (r.passenger_id, r.driver_id)
  );
$$;

grant execute on function private.is_ride_participant(uuid) to authenticated;

create policy ride_messages_select on public.ride_messages
  for select to authenticated
  using ((select private.is_admin()) or private.is_ride_participant(ride_id));

create policy ride_chat_reads_select_own on public.ride_chat_reads
  for select to authenticated using (user_id = (select auth.uid()));

alter publication supabase_realtime add table public.ride_messages;

-- Hora en que terminó el viaje (o null si sigue activo).
create function private.ride_ended_at(p_ride public.rides)
returns timestamptz
language sql
immutable
set search_path = ''
as $$
  select case p_ride.status
    when 'completed' then p_ride.completed_at
    when 'cancelled' then p_ride.cancelled_at
  end;
$$;

-- Se puede escribir con el viaje en curso, o hasta 7 días después si alguien lo reanudó.
create function private.ride_chat_writable(p_ride public.rides)
returns boolean
language sql
stable
set search_path = ''
as $$
  select p_ride.driver_id is not null and (
    p_ride.status in ('accepted', 'arriving', 'in_progress')
    or (p_ride.chat_reopened_at is not null
        and private.ride_ended_at(p_ride) > now() - interval '7 days')
  );
$$;

create function public.send_ride_message(p_ride_id uuid, p_body text)
returns public.ride_messages
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ride public.rides;
  v_body text := nullif(trim(p_body), '');
  v_msg public.ride_messages;
  v_to uuid;
  v_name text;
begin
  if v_body is null then
    raise exception 'Escribe un mensaje' using errcode = '22023';
  end if;
  if char_length(v_body) > 500 then
    raise exception 'El mensaje no puede pasar de 500 caracteres' using errcode = '22023';
  end if;

  select * into v_ride from public.rides
  where id = p_ride_id and (select auth.uid()) in (passenger_id, driver_id);
  if not found or not private.ride_chat_writable(v_ride) then
    raise exception 'Este chat está archivado' using errcode = 'P0001';
  end if;

  insert into public.ride_messages (ride_id, sender_id, body)
  values (p_ride_id, (select auth.uid()), v_body)
  returning * into v_msg;

  insert into public.ride_chat_reads (ride_id, user_id, last_read_at)
  values (p_ride_id, (select auth.uid()), v_msg.created_at)
  on conflict (ride_id, user_id) do update set last_read_at = excluded.last_read_at;

  v_to := case when v_ride.passenger_id = (select auth.uid()) then v_ride.driver_id else v_ride.passenger_id end;
  select initcap(split_part(trim(full_name), ' ', 1)) into v_name from public.profiles where id = (select auth.uid());
  perform private.send_push(v_to, coalesce(v_name, 'Facilito'), left(v_body, 140),
    jsonb_build_object('ride_id', p_ride_id, 'kind', 'chat'));

  return v_msg;
end;
$$;

create function public.reopen_ride_chat(p_ride_id uuid, p_reason public.ride_chat_issue)
returns public.rides
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ride public.rides;
  v_to uuid;
  v_label text;
begin
  if p_reason is null then
    raise exception 'Elige el motivo' using errcode = '22023';
  end if;

  update public.rides r
  set chat_reopened_at = now(),
      chat_reopened_by = (select auth.uid()),
      chat_reopen_reason = p_reason
  where r.id = p_ride_id
    and (select auth.uid()) in (r.passenger_id, r.driver_id)
    and r.driver_id is not null
    and r.chat_reopened_at is null
    and private.ride_ended_at(r) > now() - interval '7 days'
  returning * into v_ride;

  if not found then
    raise exception 'Este chat no se puede reanudar' using errcode = 'P0001';
  end if;

  v_label := case p_reason
    when 'forgotten_item' then 'Objeto olvidado'
    when 'payment' then 'Problema con el cobro'
    when 'behavior' then 'Problema de conducta'
    else 'Otro problema'
  end;

  insert into public.ride_messages (ride_id, sender_id, body, is_system)
  values (p_ride_id, (select auth.uid()), 'Conversación reanudada: ' || v_label, true);

  v_to := case when v_ride.passenger_id = (select auth.uid()) then v_ride.driver_id else v_ride.passenger_id end;
  perform private.send_push(v_to, 'Reanudaron el chat de un viaje', v_label || '. Toca para responder.',
    jsonb_build_object('ride_id', p_ride_id, 'kind', 'chat'));

  return v_ride;
end;
$$;

create function public.mark_ride_chat_read(p_ride_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_ride_participant(p_ride_id) then
    return;
  end if;
  insert into public.ride_chat_reads (ride_id, user_id, last_read_at)
  values (p_ride_id, (select auth.uid()), now())
  on conflict (ride_id, user_id) do update set last_read_at = excluded.last_read_at;
end;
$$;

-- Conversaciones del usuario, la más reciente primero.
create function public.get_my_chats(p_limit integer default 50)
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
         last.body, last.created_at,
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

-- Estado del chat de un viaje para su pantalla.
create function public.get_ride_chat(p_ride_id uuid)
returns table (
  other_name text,
  my_role text,
  ride_status public.ride_status,
  writable boolean,
  can_reopen boolean,
  reopen_reason public.ride_chat_issue
)
language sql
stable
security definer
set search_path = ''
as $$
  select initcap(split_part(trim(o.full_name), ' ', 1)),
         case when r.driver_id = (select auth.uid()) then 'driver' else 'passenger' end,
         r.status,
         private.ride_chat_writable(r),
         r.chat_reopened_at is null and private.ride_ended_at(r) > now() - interval '7 days',
         r.chat_reopen_reason
  from public.rides r
  join public.profiles o
    on o.id = case when r.driver_id = (select auth.uid()) then r.passenger_id else r.driver_id end
  where r.id = p_ride_id
    and r.driver_id is not null
    and (select auth.uid()) in (r.passenger_id, r.driver_id);
$$;

revoke execute on function public.send_ride_message(uuid, text) from public, anon;
revoke execute on function public.reopen_ride_chat(uuid, public.ride_chat_issue) from public, anon;
revoke execute on function public.mark_ride_chat_read(uuid) from public, anon;
revoke execute on function public.get_my_chats(integer) from public, anon;
revoke execute on function public.get_ride_chat(uuid) from public, anon;
grant execute on function public.send_ride_message(uuid, text) to authenticated;
grant execute on function public.reopen_ride_chat(uuid, public.ride_chat_issue) to authenticated;
grant execute on function public.mark_ride_chat_read(uuid) to authenticated;
grant execute on function public.get_my_chats(integer) to authenticated;
grant execute on function public.get_ride_chat(uuid) to authenticated;

-- La reanudación solo entra por reopen_ride_chat, nunca al crear el viaje.
create function private.rides_clear_chat_on_insert()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not private.is_privileged() then
    new.chat_reopened_at := null;
    new.chat_reopened_by := null;
    new.chat_reopen_reason := null;
  end if;
  return new;
end;
$$;

create trigger rides_clear_chat_on_insert
  before insert on public.rides
  for each row execute function private.rides_clear_chat_on_insert();
