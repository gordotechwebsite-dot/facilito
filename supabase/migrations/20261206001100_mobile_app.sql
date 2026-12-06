-- Facilito · Soporte para la app móvil: cobro al conductor, calificaciones, cambio de destino y ETA.

-- Llaves de cobro del conductor (el pasajero le paga directo por Nequi o Bre-B).
alter table public.driver_profiles
  add column nequi_phone text check (nequi_phone ~ '^3[0-9]{9}$'),
  add column bre_b_key text check (char_length(bre_b_key) between 3 and 80);

comment on column public.driver_profiles.nequi_phone is 'Celular Nequi donde el conductor recibe pagos de pasajeros.';
comment on column public.driver_profiles.bre_b_key is 'Llave Bre-B donde el conductor recibe pagos de pasajeros.';

-- Calificación del pasajero al conductor.
alter table public.rides
  add column passenger_rating smallint check (passenger_rating between 1 and 5),
  add column passenger_comment text check (char_length(passenger_comment) <= 300),
  add column rated_at timestamptz;

-- Permite que solo update_ride_destination cambie destino y tarifa de un viaje activo.
create or replace function private.rides_before_update()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_reroute boolean := coalesce(current_setting('facilito.reroute', true), '') = 'on';
begin
  if (new.passenger_id, new.city_id, new.origin_lat, new.origin_lng, new.created_at)
     is distinct from
     (old.passenger_id, old.city_id, old.origin_lat, old.origin_lng, old.created_at)
     or (not v_reroute and (new.dest_lat, new.dest_lng, new.distance_km, new.duration_min, new.estimated_fare)
         is distinct from (old.dest_lat, old.dest_lng, old.distance_km, old.duration_min, old.estimated_fare)) then
    raise exception 'Los datos de origen, destino y tarifa no se pueden modificar' using errcode = '42501';
  end if;

  if old.status in ('completed', 'cancelled') then
    if new.status is distinct from old.status
       or new.driver_id is distinct from old.driver_id
       or new.final_fare is distinct from old.final_fare
       or new.commission_amount is distinct from old.commission_amount then
      raise exception 'El viaje ya finalizó' using errcode = 'P0001';
    end if;
    return new;
  end if;

  if new.status is distinct from old.status then
    if not (
      (old.status = 'searching' and new.status in ('accepted', 'cancelled'))
      or (old.status = 'accepted' and new.status in ('arriving', 'in_progress', 'cancelled'))
      or (old.status = 'arriving' and new.status in ('in_progress', 'cancelled'))
      or (old.status = 'in_progress' and new.status in ('completed', 'cancelled'))
    ) then
      raise exception 'Cambio de estado no permitido: % → %', old.status, new.status using errcode = 'P0001';
    end if;

    case new.status
      when 'accepted' then new.accepted_at := now();
      when 'arriving' then new.arriving_at := now();
      when 'in_progress' then new.started_at := now();
      when 'completed' then new.completed_at := now();
      when 'cancelled' then new.cancelled_at := now();
      else null;
    end case;
  end if;

  if old.driver_id is not null and new.driver_id is distinct from old.driver_id then
    raise exception 'El conductor del viaje no se puede cambiar' using errcode = 'P0001';
  end if;

  return new;
end;
$$;

-- Tiempo estimado (min) para que llegue la moto disponible más cercana. No expone ubicaciones.
create function public.nearest_driver_eta(p_lat double precision, p_lng double precision)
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
    and d.status = 'approved'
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

-- Datos del conductor que ve el pasajero durante su viaje (sin saldo ni documentos).
create function public.get_ride_driver(p_ride_id uuid)
returns table (
  driver_id uuid,
  full_name text,
  phone text,
  avatar_url text,
  rating_avg numeric,
  rating_count integer,
  motorcycle_brand text,
  motorcycle_model text,
  motorcycle_plate text,
  motorcycle_color text,
  nequi_phone text,
  bre_b_key text,
  lat double precision,
  lng double precision,
  location_updated_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  return query
    select d.user_id, p.full_name, p.phone, p.avatar_url, p.rating_avg, p.rating_count,
           d.motorcycle_brand, d.motorcycle_model, d.motorcycle_plate, d.motorcycle_color,
           d.nequi_phone, d.bre_b_key,
           extensions.st_y(d.current_location::extensions.geometry),
           extensions.st_x(d.current_location::extensions.geometry),
           d.location_updated_at
    from public.rides r
    join public.driver_profiles d on d.user_id = r.driver_id
    join public.profiles p on p.id = d.user_id
    where r.id = p_ride_id
      and (r.passenger_id = (select auth.uid()) or private.is_admin())
      and (r.status in ('accepted', 'arriving', 'in_progress')
           or (r.status = 'completed' and r.completed_at > now() - interval '1 day'));
end;
$$;

-- Datos del pasajero que ve el conductor durante el viaje.
create function public.get_ride_passenger(p_ride_id uuid)
returns table (passenger_id uuid, full_name text, phone text, avatar_url text, rating_avg numeric)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  return query
    select p.id, p.full_name, p.phone, p.avatar_url, p.rating_avg
    from public.rides r
    join public.profiles p on p.id = r.passenger_id
    where r.id = p_ride_id
      and (r.driver_id = (select auth.uid()) or private.is_admin())
      and r.status in ('accepted', 'arriving', 'in_progress', 'completed');
end;
$$;

-- El pasajero cambia el destino de un viaje activo; la tarifa se recalcula en el servidor.
create function public.update_ride_destination(
  p_ride_id uuid,
  p_dest_lat double precision,
  p_dest_lng double precision,
  p_dest_address text,
  p_distance_km numeric,
  p_duration_min numeric default 0
)
returns public.rides
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ride public.rides;
  v_city public.cities%rowtype;
  v_dest extensions.geography;
  v_straight_km numeric;
begin
  select * into v_ride from public.rides
  where id = p_ride_id and passenger_id = (select auth.uid())
  for update;
  if not found then
    raise exception 'Viaje no encontrado' using errcode = 'P0002';
  end if;
  if v_ride.status not in ('searching', 'accepted', 'arriving', 'in_progress') then
    raise exception 'Este viaje ya no se puede modificar' using errcode = 'P0001';
  end if;
  if char_length(coalesce(p_dest_address, '')) not between 3 and 200 then
    raise exception 'Dirección de destino inválida' using errcode = '22023';
  end if;

  select * into v_city from public.cities where id = v_ride.city_id;
  v_dest := private.make_point(p_dest_lat, p_dest_lng);
  if not extensions.st_dwithin(v_dest, v_city.bounds::extensions.geography, 5000) then
    raise exception 'El destino está fuera del área de cobertura de %', v_city.name using errcode = 'P0001';
  end if;

  v_straight_km := extensions.st_distance(v_ride.origin_location, v_dest) / 1000.0;
  if v_straight_km < 0.1 then
    raise exception 'El origen y el destino son demasiado cercanos' using errcode = 'P0001';
  end if;
  if p_distance_km is null or p_distance_km < v_straight_km * 0.95
     or p_distance_km > v_straight_km * 4 + 2 or p_distance_km > 60 then
    raise exception 'La distancia reportada no es válida para este recorrido' using errcode = 'P0001';
  end if;

  perform set_config('facilito.reroute', 'on', true);
  update public.rides
  set dest_lat = p_dest_lat,
      dest_lng = p_dest_lng,
      dest_location = v_dest,
      dest_address = p_dest_address,
      distance_km = p_distance_km,
      duration_min = greatest(coalesce(p_duration_min, 0), 0),
      estimated_fare = private.calculate_fare(v_ride.city_id, p_distance_km, greatest(coalesce(p_duration_min, 0), 0))
  where id = p_ride_id
  returning * into v_ride;
  perform set_config('facilito.reroute', 'off', true);

  return v_ride;
end;
$$;

-- El pasajero califica al conductor (una sola vez por viaje completado).
create function public.rate_ride(p_ride_id uuid, p_rating smallint, p_comment text default null)
returns public.rides
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ride public.rides;
begin
  if p_rating is null or p_rating not between 1 and 5 then
    raise exception 'La calificación debe estar entre 1 y 5' using errcode = '22023';
  end if;

  update public.rides
  set passenger_rating = p_rating,
      passenger_comment = nullif(left(trim(p_comment), 300), ''),
      rated_at = now()
  where id = p_ride_id
    and passenger_id = (select auth.uid())
    and status = 'completed'
    and passenger_rating is null
  returning * into v_ride;
  if not found then
    raise exception 'Este viaje no se puede calificar' using errcode = 'P0001';
  end if;

  update public.profiles p
  set rating_avg = round((p.rating_avg * p.rating_count + p_rating) / (p.rating_count + 1), 2),
      rating_count = p.rating_count + 1
  where p.id = v_ride.driver_id;

  return v_ride;
end;
$$;

revoke execute on function public.nearest_driver_eta(double precision, double precision) from public, anon;
revoke execute on function public.get_ride_driver(uuid) from public, anon;
revoke execute on function public.get_ride_passenger(uuid) from public, anon;
revoke execute on function public.update_ride_destination(uuid, double precision, double precision, text, numeric, numeric) from public, anon;
revoke execute on function public.rate_ride(uuid, smallint, text) from public, anon;

grant execute on function public.nearest_driver_eta(double precision, double precision) to authenticated;
grant execute on function public.get_ride_driver(uuid) to authenticated;
grant execute on function public.get_ride_passenger(uuid) to authenticated;
grant execute on function public.update_ride_destination(uuid, double precision, double precision, text, numeric, numeric) to authenticated;
grant execute on function public.rate_ride(uuid, smallint, text) to authenticated;
