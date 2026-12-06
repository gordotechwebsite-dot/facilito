-- Facilito · Viajes entre ciudades del corredor Tunja – Paipa – Duitama – Santa Rosa de Viterbo – Sogamoso.
-- El viaje debe iniciar dentro de una ciudad activa (su tarifa aplica a todo el recorrido) y puede terminar
-- en cualquier punto de la zona de operación: el contorno de todas las ciudades activas más 5 km.

insert into public.cities
  (slug, name, department, center, bounds, base_fare, per_km_rate, per_min_rate, minimum_fare, commission_percentage, is_active)
values
  (
    'paipa', 'Paipa', 'Boyacá',
    extensions.st_setsrid(extensions.st_makepoint(-73.1175, 5.7800), 4326)::extensions.geography,
    extensions.st_geomfromtext(
      'POLYGON((-73.1400 5.7600, -73.0950 5.7600, -73.0900 5.7800, -73.0950 5.8000, -73.1400 5.8000, -73.1450 5.7800, -73.1400 5.7600))',
      4326
    ),
    2300, 850, 140, 4000, 10, true
  ),
  (
    'santa-rosa-de-viterbo', 'Santa Rosa de Viterbo', 'Boyacá',
    extensions.st_setsrid(extensions.st_makepoint(-72.9822, 5.8747), 4326)::extensions.geography,
    extensions.st_geomfromtext(
      'POLYGON((-72.9950 5.8620, -72.9700 5.8620, -72.9650 5.8750, -72.9700 5.8880, -72.9950 5.8880, -73.0000 5.8750, -72.9950 5.8620))',
      4326
    ),
    2300, 850, 140, 4000, 10, true
  )
on conflict (slug) do update set
  name = excluded.name,
  department = excluded.department,
  center = excluded.center,
  bounds = excluded.bounds;

-- Zona de operación: contorno convexo de las ciudades activas + 5 km (incluye las vías entre ellas).
create function private.in_service_area(p_lat double precision, p_lng double precision)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    extensions.st_dwithin(
      private.make_point(p_lat, p_lng),
      (select extensions.st_convexhull(extensions.st_collect(c.bounds)) from public.cities c where c.is_active)::extensions.geography,
      5000
    ),
    false
  );
$$;

revoke execute on function private.in_service_area(double precision, double precision) from public, anon;
grant execute on function private.in_service_area(double precision, double precision) to authenticated, service_role;

alter table public.rides
  drop constraint rides_distance_km_check,
  add constraint rides_distance_km_check check (distance_km > 0 and distance_km <= 150);

comment on column public.cities.bounds is 'Polígono urbano (WGS84). Los viajes inician dentro de él y pueden terminar en otra ciudad activa.';

create or replace function public.estimate_fare(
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
  if p_distance_km is null or p_distance_km <= 0 or p_distance_km > 150 then
    raise exception 'Distancia inválida' using errcode = '22023';
  end if;
  return query
    select c.id, c.name, private.calculate_fare(c.id, p_distance_km, greatest(coalesce(p_duration_min, 0), 0))
    from public.cities c where c.id = v_city_id;
end;
$$;

create or replace function private.rides_before_insert()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_city public.cities%rowtype;
  v_straight_km numeric;
begin
  if not private.is_privileged() then
    new.status := 'searching';
    new.driver_id := null;
    new.final_fare := null;
    new.commission_amount := null;
    new.payment_status := 'pending';
    new.cancelled_by := null;
    new.cancellation_reason := null;
    new.created_at := now();
    new.accepted_at := null;
    new.arriving_at := null;
    new.started_at := null;
    new.completed_at := null;
    new.cancelled_at := null;
  end if;

  new.origin_location := private.make_point(new.origin_lat, new.origin_lng);
  new.dest_location := private.make_point(new.dest_lat, new.dest_lng);

  new.city_id := private.city_for_point(new.origin_lat, new.origin_lng);
  if new.city_id is null then
    raise exception 'Facilito aún no opera en el punto de origen' using errcode = 'P0001';
  end if;

  select * into v_city from public.cities where id = new.city_id;

  if not private.in_service_area(new.dest_lat, new.dest_lng) then
    raise exception 'El destino está fuera de la zona donde opera Facilito' using errcode = 'P0001';
  end if;

  v_straight_km := extensions.st_distance(new.origin_location, new.dest_location) / 1000.0;
  if v_straight_km < 0.1 then
    raise exception 'El origen y el destino son demasiado cercanos' using errcode = 'P0001';
  end if;
  if new.distance_km < v_straight_km * 0.95 or new.distance_km > v_straight_km * 4 + 2 then
    raise exception 'La distancia reportada no es válida para este recorrido' using errcode = 'P0001';
  end if;

  new.estimated_fare := private.calculate_fare(new.city_id, new.distance_km, new.duration_min);
  return new;
end;
$$;

create or replace function public.update_ride_destination(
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

  v_dest := private.make_point(p_dest_lat, p_dest_lng);
  if not private.in_service_area(p_dest_lat, p_dest_lng) then
    raise exception 'El destino está fuera de la zona donde opera Facilito' using errcode = 'P0001';
  end if;

  v_straight_km := extensions.st_distance(v_ride.origin_location, v_dest) / 1000.0;
  if v_straight_km < 0.1 then
    raise exception 'El origen y el destino son demasiado cercanos' using errcode = 'P0001';
  end if;
  if p_distance_km is null or p_distance_km < v_straight_km * 0.95
     or p_distance_km > v_straight_km * 4 + 2 or p_distance_km > 150 then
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
