-- Facilito · Verificación de conductores: estados, datos personales, documentos, referencias,
-- autorización de tratamiento de datos (Ley 1581 de 2012) y checklist interno de administración.

alter type public.driver_status rename value 'pending' to 'pending_verification';
alter type public.driver_status rename value 'approved' to 'active';
alter table public.driver_profiles alter column status set default 'pending_verification';

create type public.license_category as enum ('A1', 'A2');

alter table public.driver_profiles
  add column id_number text check (id_number ~ '^[0-9]{6,10}$'),
  add column id_issue_date date check (id_issue_date >= date '1940-01-01'),
  add column contact_phone text check (contact_phone ~ '^\+573[0-9]{9}$'),
  add column email text check (char_length(email) <= 120 and email ~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  add column motorcycle_year smallint check (motorcycle_year between 1980 and 2100),
  add column license_category public.license_category,
  add column id_front_url text,
  add column id_back_url text,
  add column property_card_url text,
  add column motorcycle_photo_url text,
  add column reference1_name text check (char_length(reference1_name) between 3 and 120),
  add column reference1_phone text check (reference1_phone ~ '^3[0-9]{9}$'),
  add column reference2_name text check (char_length(reference2_name) between 3 and 120),
  add column reference2_phone text check (reference2_phone ~ '^3[0-9]{9}$'),
  add column data_consent_accepted boolean not null default false,
  add column data_consent_accepted_at timestamptz,
  add column verification_checklist jsonb not null default '{}'::jsonb,
  add constraint driver_consent_has_timestamp check (
    not data_consent_accepted or data_consent_accepted_at is not null
  );

comment on column public.driver_profiles.selfie_url is 'Selfie del conductor sosteniendo su cédula junto al rostro.';
comment on column public.driver_profiles.data_consent_accepted is 'Autorización de tratamiento de datos y consulta de antecedentes (Ley 1581 de 2012).';
comment on column public.driver_profiles.data_consent_accepted_at is 'Momento exacto (servidor) en que se aceptó la autorización en el último envío.';
comment on column public.driver_profiles.verification_checklist is 'Checklist interno del administrador. Solo lo cambia admin_review_driver.';

create or replace function private.driver_profiles_guard()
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

  if new.id_issue_date > current_date then
    raise exception 'La fecha de expedición no puede ser futura' using errcode = '22023';
  end if;

  if tg_op = 'INSERT' then
    if not v_privileged then
      if not new.data_consent_accepted then
        raise exception 'Debes autorizar el tratamiento de tus datos para continuar' using errcode = 'P0001';
      end if;
      new.data_consent_accepted_at := now();
      new.status := 'pending_verification';
      new.credit_balance := 0;
      new.is_online := false;
      new.rejection_reason := null;
      new.reviewed_by := null;
      new.reviewed_at := null;
      new.verification_checklist := '{}'::jsonb;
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
       or new.reviewed_at is distinct from old.reviewed_at
       or new.verification_checklist is distinct from old.verification_checklist then
      raise exception 'No tienes permiso para cambiar el estado de revisión' using errcode = '42501';
    end if;

    if old.data_consent_accepted and not new.data_consent_accepted then
      raise exception 'Para revocar la autorización escribe a soporte' using errcode = 'P0001';
    end if;

    v_docs_changed := (new.city_id, new.license_number, new.motorcycle_brand, new.motorcycle_model,
                       new.motorcycle_plate, new.motorcycle_color, new.soat_url, new.tecno_url,
                       new.license_url, new.selfie_url, new.id_number, new.id_issue_date,
                       new.contact_phone, new.email, new.motorcycle_year, new.license_category,
                       new.id_front_url, new.id_back_url, new.property_card_url,
                       new.motorcycle_photo_url, new.reference1_name, new.reference1_phone,
                       new.reference2_name, new.reference2_phone)
      is distinct from (old.city_id, old.license_number, old.motorcycle_brand, old.motorcycle_model,
                        old.motorcycle_plate, old.motorcycle_color, old.soat_url, old.tecno_url,
                        old.license_url, old.selfie_url, old.id_number, old.id_issue_date,
                        old.contact_phone, old.email, old.motorcycle_year, old.license_category,
                        old.id_front_url, old.id_back_url, old.property_card_url,
                        old.motorcycle_photo_url, old.reference1_name, old.reference1_phone,
                        old.reference2_name, old.reference2_phone);

    if v_docs_changed then
      if old.status = 'suspended' then
        raise exception 'Tu cuenta está suspendida; comunícate con soporte' using errcode = 'P0001';
      end if;
      if not new.data_consent_accepted then
        raise exception 'Debes autorizar el tratamiento de tus datos para continuar' using errcode = 'P0001';
      end if;
      new.data_consent_accepted_at := now();
      new.verification_checklist := '{}'::jsonb;
      -- Cualquier cambio de datos o documentos vuelve a revisión.
      if old.status in ('active', 'rejected') then
        new.status := 'pending_verification';
        new.rejection_reason := null;
        new.is_online := false;
      end if;
    elsif new.data_consent_accepted and not old.data_consent_accepted then
      new.data_consent_accepted_at := now();
    else
      new.data_consent_accepted_at := old.data_consent_accepted_at;
    end if;
  end if;

  if new.status <> 'active' then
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

create or replace function private.is_online_driver_in_city(p_city_id uuid)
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
      and d.status = 'active'
      and d.is_online
      and d.city_id = p_city_id
  );
end;
$$;

create or replace function private.profiles_guard()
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
      where d.user_id = new.id and d.status = 'active'
    ) then
      raise exception 'Debes ser conductor aprobado para activar el modo conductor' using errcode = 'P0001';
    end if;
  end if;

  return new;
end;
$$;

create or replace function public.set_driver_online(p_online boolean)
returns public.driver_profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_driver public.driver_profiles;
begin
  select * into v_driver from public.driver_profiles where user_id = (select auth.uid()) for update;
  if not found then
    raise exception 'No tienes perfil de conductor' using errcode = 'P0002';
  end if;
  if p_online and v_driver.status <> 'active' then
    raise exception 'Tu cuenta de conductor aún no está aprobada' using errcode = 'P0001';
  end if;
  update public.driver_profiles set is_online = p_online
  where user_id = v_driver.user_id
  returning * into v_driver;
  return v_driver;
end;
$$;

create or replace function public.accept_ride(p_ride_id uuid)
returns public.rides
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_driver public.driver_profiles;
  v_ride public.rides;
begin
  select * into v_driver from public.driver_profiles where user_id = v_uid;
  if not found or v_driver.status <> 'active' then
    raise exception 'Solo conductores aprobados pueden aceptar viajes' using errcode = '42501';
  end if;
  if not v_driver.is_online then
    raise exception 'Debes estar en línea para aceptar viajes' using errcode = 'P0001';
  end if;
  if v_driver.credit_balance <= 0 then
    raise exception 'Saldo insuficiente: recarga crédito para aceptar viajes' using errcode = 'P0001';
  end if;

  update public.rides r
  set driver_id = v_uid, status = 'accepted'
  where r.id = p_ride_id
    and r.status = 'searching'
    and r.city_id = v_driver.city_id
    and r.passenger_id <> v_uid
  returning * into v_ride;

  if not found then
    raise exception 'El viaje ya no está disponible' using errcode = 'P0001';
  end if;
  return v_ride;
end;
$$;

create or replace function public.nearest_driver_eta(p_lat double precision, p_lng double precision)
returns integer
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_city_id uuid := private.city_for_point(p_lat, p_lng);
  v_distance_m double precision;
begin
  if v_city_id is null then
    return null;
  end if;
  select min(extensions.st_distance(d.current_location, private.make_point(p_lat, p_lng)))
  into v_distance_m
  from public.driver_profiles d
  where d.city_id = v_city_id
    and d.status = 'active'
    and d.is_online
    and d.credit_balance > 0
    and d.current_location is not null
    and d.location_updated_at > now() - interval '10 minutes'
    and d.user_id <> (select auth.uid())
    and not exists (
      select 1 from public.rides r
      where r.driver_id = d.user_id and r.status in ('accepted', 'arriving', 'in_progress')
    );
  if v_distance_m is null then
    return null;
  end if;
  -- Velocidad urbana promedio en moto: 25 km/h, mínimo 2 minutos.
  return greatest(2, ceil(v_distance_m / 1000.0 / 25.0 * 60.0))::integer;
end;
$$;

-- Admin: aprobar (con checklist completo), rechazar o suspender a un conductor.
drop function public.admin_review_driver(uuid, public.driver_status, text);

create function public.admin_review_driver(
  p_driver_id uuid,
  p_status public.driver_status,
  p_reason text default null,
  p_checklist jsonb default '{}'::jsonb
)
returns public.driver_profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_driver public.driver_profiles;
  v_checklist jsonb := coalesce(p_checklist, '{}'::jsonb);
  v_key text;
begin
  if not private.is_admin() then
    raise exception 'Solo administradores' using errcode = '42501';
  end if;
  if p_status = 'pending_verification' then
    raise exception 'Estado de revisión inválido' using errcode = '22023';
  end if;
  if p_status in ('rejected', 'suspended') and nullif(trim(p_reason), '') is null then
    raise exception 'Indica el motivo' using errcode = '22023';
  end if;

  select * into v_driver from public.driver_profiles where user_id = p_driver_id for update;
  if not found then
    raise exception 'Conductor no encontrado' using errcode = 'P0002';
  end if;

  if p_status = 'active' then
    foreach v_key in array array['police_rnmc', 'judicial', 'simit', 'runt_documents', 'identity_moto'] loop
      if coalesce((v_checklist ->> v_key)::boolean, false) is not true then
        raise exception 'Completa el checklist de verificación antes de aprobar' using errcode = 'P0001';
      end if;
    end loop;
    if not v_driver.data_consent_accepted then
      raise exception 'El conductor no ha aceptado la autorización de datos' using errcode = 'P0001';
    end if;
    if v_driver.id_number is null or v_driver.id_issue_date is null or v_driver.contact_phone is null
       or v_driver.email is null or v_driver.motorcycle_year is null or v_driver.license_category is null
       or v_driver.id_front_url is null or v_driver.id_back_url is null
       or v_driver.property_card_url is null or v_driver.motorcycle_photo_url is null
       or v_driver.reference1_name is null or v_driver.reference1_phone is null
       or v_driver.reference2_name is null or v_driver.reference2_phone is null then
      raise exception 'La solicitud está incompleta; recházala para que el conductor la complete' using errcode = 'P0001';
    end if;
  end if;

  update public.driver_profiles
  set status = p_status,
      rejection_reason = case when p_status = 'active' then null else trim(p_reason) end,
      verification_checklist = v_checklist,
      reviewed_by = (select auth.uid()),
      reviewed_at = now()
  where user_id = p_driver_id
  returning * into v_driver;

  if p_status = 'active' then
    update public.profiles set role = 'driver' where id = p_driver_id and role = 'passenger';
  else
    update public.profiles set active_mode = 'passenger' where id = p_driver_id;
  end if;

  return v_driver;
end;
$$;

revoke all on function public.admin_review_driver(uuid, public.driver_status, text, jsonb) from public, anon;
grant execute on function public.admin_review_driver(uuid, public.driver_status, text, jsonb) to authenticated, service_role;

-- El pasajero solo ve los datos públicos del conductor mediante get_ride_driver.
drop policy "Pasajero ve a su conductor durante el viaje" on public.driver_profiles;

-- Los documentos de conductor no se sobrescriben: cada envío sube un archivo nuevo.
drop policy "Documentos y comprobantes: el dueño reemplaza" on storage.objects;

create policy "Comprobantes: el dueño reemplaza"
on storage.objects for update
to authenticated
using (
  bucket_id = 'payment-receipts'
  and (storage.foldername(name))[1] = (select auth.uid())::text
)
with check (
  bucket_id = 'payment-receipts'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

-- Cambiar el nombre legal vuelve a enviar la solicitud a revisión.
create function private.requeue_driver_on_name_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.full_name is distinct from old.full_name and not private.is_admin() then
    update public.driver_profiles
       set status = 'pending_verification',
           rejection_reason = null,
           is_online = false,
           verification_checklist = '{}'::jsonb
     where user_id = new.id
       and status in ('active', 'rejected');
  end if;
  return null;
end;
$$;

revoke all on function private.requeue_driver_on_name_change() from public, anon, authenticated;

create trigger profiles_requeue_driver
after update of full_name on public.profiles
for each row execute function private.requeue_driver_on_name_change();
