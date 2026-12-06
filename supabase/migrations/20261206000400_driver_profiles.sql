-- Facilito · Perfil de conductor: documentos, motocicleta, estado, ubicación y saldo

create table public.driver_profiles (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  city_id uuid references public.cities (id),
  status public.driver_status not null default 'pending',
  license_number text check (license_number ~ '^[0-9]{5,20}$'),
  motorcycle_brand text check (char_length(motorcycle_brand) between 2 and 40),
  motorcycle_model text check (char_length(motorcycle_model) between 1 and 40),
  motorcycle_plate text unique check (motorcycle_plate ~ '^[A-Z]{3}[0-9]{2}[A-Z]$'),
  motorcycle_color text check (char_length(motorcycle_color) between 3 and 30),
  soat_url text,
  tecno_url text,
  license_url text,
  selfie_url text,
  is_online boolean not null default false,
  current_location extensions.geography(Point, 4326),
  location_updated_at timestamptz,
  credit_balance numeric(12, 2) not null default 0,
  rejection_reason text,
  reviewed_by uuid references public.profiles (id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint driver_online_requires_approval check (not is_online or status = 'approved'),
  constraint driver_rejection_requires_reason check (
    status not in ('rejected', 'suspended') or rejection_reason is not null
  ),
  constraint driver_approval_requires_documents check (
    status <> 'approved' or (
      city_id is not null
      and license_number is not null
      and motorcycle_brand is not null
      and motorcycle_model is not null
      and motorcycle_plate is not null
      and motorcycle_color is not null
      and soat_url is not null
      and tecno_url is not null
      and license_url is not null
      and selfie_url is not null
    )
  )
);

comment on table public.driver_profiles is 'Datos de conductor. El estado y el saldo solo los cambia el sistema/administración.';
comment on column public.driver_profiles.credit_balance is 'Saldo prepagado (COP). Solo cambia mediante wallet_transactions aprobadas.';
comment on column public.driver_profiles.soat_url is 'Ruta en el bucket privado driver-documents.';

create index driver_profiles_status_idx on public.driver_profiles (status);
create index driver_profiles_city_online_idx on public.driver_profiles (city_id) where is_online;
create index driver_profiles_location_gix on public.driver_profiles using gist (current_location) where is_online;

create trigger driver_profiles_set_updated_at
before update on public.driver_profiles
for each row execute function private.set_updated_at();

create function private.driver_profiles_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_privileged boolean := private.is_privileged();
  v_docs_changed boolean;
begin
  if new.motorcycle_plate is not null then
    new.motorcycle_plate := upper(regexp_replace(new.motorcycle_plate, '[\s-]', '', 'g'));
  end if;

  if tg_op = 'INSERT' then
    if not v_privileged then
      new.status := 'pending';
      new.credit_balance := 0;
      new.is_online := false;
      new.rejection_reason := null;
      new.reviewed_by := null;
      new.reviewed_at := null;
    elsif new.credit_balance <> 0 then
      raise exception 'El saldo inicial debe ser 0; usa wallet_transactions' using errcode = '42501';
    end if;
    return new;
  end if;

  if new.user_id is distinct from old.user_id then
    raise exception 'No se puede cambiar el usuario del conductor' using errcode = '42501';
  end if;

  if new.credit_balance is distinct from old.credit_balance
     and coalesce(current_setting('facilito.ledger_write', true), '') <> 'on' then
    raise exception 'El saldo solo cambia mediante transacciones de billetera' using errcode = '42501';
  end if;

  if not v_privileged then
    if new.status is distinct from old.status
       or new.rejection_reason is distinct from old.rejection_reason
       or new.reviewed_by is distinct from old.reviewed_by
       or new.reviewed_at is distinct from old.reviewed_at then
      raise exception 'No tienes permiso para cambiar el estado de revisión' using errcode = '42501';
    end if;

    v_docs_changed := (new.city_id, new.license_number, new.motorcycle_brand, new.motorcycle_model,
                       new.motorcycle_plate, new.motorcycle_color, new.soat_url, new.tecno_url,
                       new.license_url, new.selfie_url)
      is distinct from (old.city_id, old.license_number, old.motorcycle_brand, old.motorcycle_model,
                        old.motorcycle_plate, old.motorcycle_color, old.soat_url, old.tecno_url,
                        old.license_url, old.selfie_url);

    if v_docs_changed then
      if old.status = 'suspended' then
        raise exception 'Tu cuenta está suspendida; comunícate con soporte' using errcode = 'P0001';
      end if;
      -- Cualquier cambio de datos o documentos vuelve a revisión.
      if old.status in ('approved', 'rejected') then
        new.status := 'pending';
        new.rejection_reason := null;
        new.is_online := false;
      end if;
    end if;
  end if;

  if new.status <> 'approved' then
    new.is_online := false;
  end if;

  if new.is_online and not old.is_online and new.credit_balance <= 0 then
    raise exception 'Saldo insuficiente: recarga crédito para conectarte' using errcode = 'P0001';
  end if;

  if new.current_location is distinct from old.current_location then
    new.location_updated_at := now();
  end if;

  return new;
end;
$$;

create trigger driver_profiles_guard
before insert or update on public.driver_profiles
for each row execute function private.driver_profiles_guard();

-- ¿El usuario autenticado es un conductor aprobado y en línea en esa ciudad?
create function private.is_online_driver_in_city(p_city_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  return exists (
    select 1 from public.driver_profiles d
    where d.user_id = (select auth.uid())
      and d.status = 'approved'
      and d.is_online
      and d.city_id = p_city_id
  );
end;
$$;

revoke all on function private.is_online_driver_in_city(uuid) from public, anon;
grant execute on function private.is_online_driver_in_city(uuid) to authenticated, service_role;

alter table public.driver_profiles enable row level security;

revoke all on public.driver_profiles from anon, authenticated;
grant select, insert, update on public.driver_profiles to authenticated;

create policy "Conductor ve su perfil"
on public.driver_profiles for select
to authenticated
using (user_id = (select auth.uid()));

create policy "Admin ve todos los conductores"
on public.driver_profiles for select
to authenticated
using ((select private.is_admin()));

create policy "Pasajero ve a su conductor durante el viaje"
on public.driver_profiles for select
to authenticated
using (private.shares_active_ride(user_id));

create policy "Usuario se registra como conductor"
on public.driver_profiles for insert
to authenticated
with check (user_id = (select auth.uid()));

create policy "Conductor edita su perfil"
on public.driver_profiles for update
to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

create policy "Admin edita conductores"
on public.driver_profiles for update
to authenticated
using ((select private.is_admin()))
with check ((select private.is_admin()));
