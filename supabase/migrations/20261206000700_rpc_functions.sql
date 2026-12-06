-- Facilito · Funciones RPC (API de negocio)
-- Todas son SECURITY DEFINER con search_path vacío y validan al usuario dentro de la función.

-- Estimación de tarifa para mostrar antes de pedir el viaje.
create function public.estimate_fare(
  p_origin_lat double precision,
  p_origin_lng double precision,
  p_distance_km numeric,
  p_duration_min numeric default 0
)
returns table (city_id uuid, city_name text, estimated_fare numeric)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_city_id uuid := private.city_for_point(p_origin_lat, p_origin_lng);
begin
  if v_city_id is null then
    raise exception 'Facilito aún no opera en este punto' using errcode = 'P0001';
  end if;
  if p_distance_km is null or p_distance_km <= 0 or p_distance_km > 60 then
    raise exception 'Distancia inválida' using errcode = '22023';
  end if;
  return query
    select c.id, c.name, private.calculate_fare(c.id, p_distance_km, greatest(coalesce(p_duration_min, 0), 0))
    from public.cities c where c.id = v_city_id;
end;
$$;

-- El conductor actualiza su ubicación GPS.
create function public.update_driver_location(p_lat double precision, p_lng double precision)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_lat not between -90 and 90 or p_lng not between -180 and 180 then
    raise exception 'Coordenadas inválidas' using errcode = '22023';
  end if;
  update public.driver_profiles
  set current_location = private.make_point(p_lat, p_lng)
  where user_id = (select auth.uid());
  if not found then
    raise exception 'No tienes perfil de conductor' using errcode = 'P0002';
  end if;
end;
$$;

-- El conductor se conecta o desconecta.
create function public.set_driver_online(p_online boolean)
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
  if p_online and v_driver.status <> 'approved' then
    raise exception 'Tu cuenta de conductor aún no está aprobada' using errcode = 'P0001';
  end if;
  update public.driver_profiles set is_online = p_online
  where user_id = v_driver.user_id
  returning * into v_driver;
  return v_driver;
end;
$$;

-- El conductor acepta una solicitud (el primero en aceptar se la queda).
create function public.accept_ride(p_ride_id uuid)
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
  if not found or v_driver.status <> 'approved' then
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

-- El conductor avanza el viaje: llegando → en curso.
create function public.update_ride_status(p_ride_id uuid, p_status public.ride_status)
returns public.rides
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ride public.rides;
begin
  if p_status not in ('arriving', 'in_progress') then
    raise exception 'Usa complete_ride o cancel_ride para ese estado' using errcode = '22023';
  end if;
  update public.rides set status = p_status
  where id = p_ride_id and driver_id = (select auth.uid())
  returning * into v_ride;
  if not found then
    raise exception 'Viaje no encontrado' using errcode = 'P0002';
  end if;
  return v_ride;
end;
$$;

-- El conductor finaliza el viaje: se cobra la tarifa y se descuenta la comisión de su saldo.
create function public.complete_ride(p_ride_id uuid)
returns public.rides
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ride public.rides;
  v_commission_pct numeric;
  v_commission numeric;
begin
  select * into v_ride from public.rides
  where id = p_ride_id and driver_id = (select auth.uid())
  for update;
  if not found then
    raise exception 'Viaje no encontrado' using errcode = 'P0002';
  end if;
  if v_ride.status <> 'in_progress' then
    raise exception 'Solo se puede finalizar un viaje en curso' using errcode = 'P0001';
  end if;

  select commission_percentage into v_commission_pct from public.cities where id = v_ride.city_id;
  v_commission := round(v_ride.estimated_fare * v_commission_pct / 100, 0);

  update public.rides
  set status = 'completed',
      final_fare = v_ride.estimated_fare,
      commission_amount = v_commission,
      payment_status = 'paid'
  where id = p_ride_id
  returning * into v_ride;

  if v_commission > 0 then
    insert into public.wallet_transactions (driver_id, ride_id, type, amount, status, notes)
    values (v_ride.driver_id, v_ride.id, 'commission_deduction', -v_commission, 'approved',
            'Comisión ' || v_commission_pct || '% del viaje');
  end if;

  return v_ride;
end;
$$;

-- Pasajero o conductor cancelan el viaje (antes de iniciarlo; el admin puede cancelar en curso).
create function public.cancel_ride(p_ride_id uuid, p_reason text default null)
returns public.rides
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_ride public.rides;
begin
  select * into v_ride from public.rides where id = p_ride_id for update;
  if not found or not (v_ride.passenger_id = v_uid or v_ride.driver_id = v_uid or private.is_admin()) then
    raise exception 'Viaje no encontrado' using errcode = 'P0002';
  end if;
  if v_ride.status = 'in_progress' and not private.is_admin() then
    raise exception 'El viaje ya inició; no se puede cancelar desde la app' using errcode = 'P0001';
  end if;

  update public.rides
  set status = 'cancelled', cancelled_by = v_uid, cancellation_reason = left(p_reason, 300)
  where id = p_ride_id
  returning * into v_ride;
  return v_ride;
end;
$$;

-- Admin: aprobar, rechazar o suspender a un conductor.
create function public.admin_review_driver(
  p_driver_id uuid,
  p_status public.driver_status,
  p_reason text default null
)
returns public.driver_profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_driver public.driver_profiles;
begin
  if not private.is_admin() then
    raise exception 'Solo administradores' using errcode = '42501';
  end if;
  if p_status = 'pending' then
    raise exception 'Estado de revisión inválido' using errcode = '22023';
  end if;
  if p_status in ('rejected', 'suspended') and nullif(trim(p_reason), '') is null then
    raise exception 'Indica el motivo' using errcode = '22023';
  end if;

  update public.driver_profiles
  set status = p_status,
      rejection_reason = case when p_status = 'approved' then null else trim(p_reason) end,
      reviewed_by = (select auth.uid()),
      reviewed_at = now()
  where user_id = p_driver_id
  returning * into v_driver;
  if not found then
    raise exception 'Conductor no encontrado' using errcode = 'P0002';
  end if;

  if p_status = 'approved' then
    update public.profiles set role = 'driver' where id = p_driver_id and role = 'passenger';
  else
    update public.profiles set active_mode = 'passenger' where id = p_driver_id;
  end if;

  return v_driver;
end;
$$;

-- Admin: aprobar o rechazar una recarga pendiente.
create function public.admin_review_wallet_transaction(
  p_transaction_id uuid,
  p_approve boolean,
  p_notes text default null
)
returns public.wallet_transactions
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tx public.wallet_transactions;
begin
  if not private.is_admin() then
    raise exception 'Solo administradores' using errcode = '42501';
  end if;
  update public.wallet_transactions
  set status = case when p_approve then 'approved'::public.wallet_transaction_status
                    else 'rejected'::public.wallet_transaction_status end,
      notes = coalesce(left(p_notes, 500), notes)
  where id = p_transaction_id and status = 'pending'
  returning * into v_tx;
  if not found then
    raise exception 'Transacción pendiente no encontrada' using errcode = 'P0002';
  end if;
  return v_tx;
end;
$$;

-- Conductores en línea cercanos (solo para administración o futuras asignaciones del servidor).
create function public.admin_nearby_drivers(
  p_lat double precision,
  p_lng double precision,
  p_radius_m integer default 3000
)
returns table (user_id uuid, full_name text, motorcycle_plate text, distance_m double precision)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'Solo administradores' using errcode = '42501';
  end if;
  return query
    select d.user_id, p.full_name, d.motorcycle_plate,
           extensions.st_distance(d.current_location, private.make_point(p_lat, p_lng))
    from public.driver_profiles d
    join public.profiles p on p.id = d.user_id
    where d.is_online
      and d.current_location is not null
      and extensions.st_dwithin(d.current_location, private.make_point(p_lat, p_lng), p_radius_m)
    order by 4
    limit 50;
end;
$$;

do $$
declare
  fn text;
begin
  foreach fn in array array[
    'public.estimate_fare(double precision, double precision, numeric, numeric)',
    'public.update_driver_location(double precision, double precision)',
    'public.set_driver_online(boolean)',
    'public.accept_ride(uuid)',
    'public.update_ride_status(uuid, public.ride_status)',
    'public.complete_ride(uuid)',
    'public.cancel_ride(uuid, text)',
    'public.admin_review_driver(uuid, public.driver_status, text)',
    'public.admin_review_wallet_transaction(uuid, boolean, text)',
    'public.admin_nearby_drivers(double precision, double precision, integer)'
  ] loop
    execute format('revoke all on function %s from public, anon', fn);
    execute format('grant execute on function %s to authenticated, service_role', fn);
  end loop;
end;
$$;
