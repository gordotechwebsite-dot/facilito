-- Facilito · Perfiles de usuario (1:1 con auth.users)

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '' check (char_length(full_name) <= 120),
  phone text unique check (phone ~ '^\+573[0-9]{9}$'),
  role public.user_role not null default 'passenger',
  active_mode public.app_mode not null default 'passenger',
  avatar_url text,
  rating_avg numeric(3, 2) not null default 5.00 check (rating_avg between 0 and 5),
  rating_count integer not null default 0 check (rating_count >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.profiles is 'Datos públicos/operativos de cada usuario. Se crea automáticamente al registrarse.';
comment on column public.profiles.active_mode is 'Modo en que el usuario está usando la app (pasajero o conductor).';

create index profiles_role_idx on public.profiles (role);

create trigger profiles_set_updated_at
before update on public.profiles
for each row execute function private.set_updated_at();

-- Crea el perfil al registrarse. El rol SIEMPRE inicia como pasajero (nunca se toma del cliente).
create function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_phone text := nullif(coalesce(new.phone, new.raw_user_meta_data ->> 'phone'), '');
begin
  if v_phone is not null and left(v_phone, 1) <> '+' then
    v_phone := '+' || v_phone;
  end if;
  if v_phone is not null and v_phone !~ '^\+573[0-9]{9}$' then
    v_phone := null;
  end if;

  insert into public.profiles (id, full_name, phone, avatar_url)
  values (
    new.id,
    left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 120),
    v_phone,
    new.raw_user_meta_data ->> 'avatar_url'
  );
  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function private.handle_new_user();

-- Evita que un usuario se otorgue rol, calificación o modo conductor sin estar aprobado.
create function private.profiles_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.id is distinct from old.id or new.created_at is distinct from old.created_at then
    raise exception 'No se puede cambiar el identificador del perfil' using errcode = '42501';
  end if;

  if not private.is_privileged() then
    if new.role is distinct from old.role then
      raise exception 'No tienes permiso para cambiar el rol' using errcode = '42501';
    end if;
    if new.rating_avg is distinct from old.rating_avg or new.rating_count is distinct from old.rating_count then
      raise exception 'No tienes permiso para cambiar la calificación' using errcode = '42501';
    end if;
  end if;

  if new.active_mode = 'driver' and old.active_mode is distinct from 'driver' then
    if not exists (
      select 1 from public.driver_profiles d
      where d.user_id = new.id and d.status = 'approved'
    ) then
      raise exception 'Debes ser conductor aprobado para activar el modo conductor' using errcode = 'P0001';
    end if;
  end if;

  return new;
end;
$$;

create trigger profiles_guard
before update on public.profiles
for each row execute function private.profiles_guard();

-- ¿Comparto un viaje activo con este usuario? (pasajero ↔ conductor)
create function private.shares_active_ride(p_other_user uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  return exists (
    select 1 from public.rides r
    where r.status in ('accepted', 'arriving', 'in_progress')
      and (
        (r.passenger_id = v_uid and r.driver_id = p_other_user)
        or (r.driver_id = v_uid and r.passenger_id = p_other_user)
      )
  );
end;
$$;

revoke all on function private.handle_new_user() from public, anon, authenticated;
revoke all on function private.shares_active_ride(uuid) from public, anon;
grant execute on function private.shares_active_ride(uuid) to authenticated, service_role;

alter table public.profiles enable row level security;

revoke all on public.profiles from anon, authenticated;
grant select, update on public.profiles to authenticated;

create policy "Usuario ve su perfil"
on public.profiles for select
to authenticated
using (id = (select auth.uid()));

create policy "Admin ve todos los perfiles"
on public.profiles for select
to authenticated
using ((select private.is_admin()));

create policy "Pasajero y conductor se ven durante un viaje activo"
on public.profiles for select
to authenticated
using (private.shares_active_ride(id));

create policy "Usuario edita su perfil"
on public.profiles for update
to authenticated
using (id = (select auth.uid()))
with check (id = (select auth.uid()));

create policy "Admin edita perfiles"
on public.profiles for update
to authenticated
using ((select private.is_admin()))
with check ((select private.is_admin()));
