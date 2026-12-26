-- Cambio de destino con un conductor asignado: se recalcula la tarifa y el conductor
-- debe aceptarlo antes de que el viaje cambie.

create type public.destination_change_status as enum ('pending', 'accepted', 'rejected', 'cancelled');

create table public.ride_destination_changes (
  id uuid primary key default gen_random_uuid(),
  ride_id uuid not null references public.rides (id) on delete cascade,
  dest_lat double precision not null,
  dest_lng double precision not null,
  dest_address text not null check (char_length(dest_address) between 3 and 200),
  distance_km numeric(8, 2) not null,
  duration_min numeric(8, 2) not null,
  previous_fare numeric(12, 2) not null,
  new_fare numeric(12, 2) not null,
  status public.destination_change_status not null default 'pending',
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

create unique index ride_destination_changes_one_pending
  on public.ride_destination_changes (ride_id) where status = 'pending';
create index ride_destination_changes_ride_idx
  on public.ride_destination_changes (ride_id, created_at desc);

alter table public.ride_destination_changes enable row level security;

create policy ride_destination_changes_select on public.ride_destination_changes
  for select to authenticated
  using ((select private.is_admin()) or private.is_ride_participant(ride_id));

grant select on public.ride_destination_changes to authenticated;

alter publication supabase_realtime add table public.ride_destination_changes;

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
  v_duration numeric := greatest(coalesce(p_duration_min, 0), 0);
  v_fare numeric;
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

  v_fare := private.calculate_fare(v_ride.city_id, p_distance_km, v_duration);

  -- Sin conductor asignado el cambio se aplica de inmediato.
  if v_ride.status = 'searching' or v_ride.driver_id is null then
    perform set_config('facilito.reroute', 'on', true);
    update public.rides
    set dest_lat = p_dest_lat,
        dest_lng = p_dest_lng,
        dest_location = v_dest,
        dest_address = p_dest_address,
        distance_km = p_distance_km,
        duration_min = v_duration,
        estimated_fare = v_fare
    where id = p_ride_id
    returning * into v_ride;
    perform set_config('facilito.reroute', 'off', true);
    return v_ride;
  end if;

  update public.ride_destination_changes
  set status = 'cancelled', resolved_at = now()
  where ride_id = p_ride_id and status = 'pending';

  insert into public.ride_destination_changes
    (ride_id, dest_lat, dest_lng, dest_address, distance_km, duration_min, previous_fare, new_fare)
  values
    (p_ride_id, p_dest_lat, p_dest_lng, p_dest_address, p_distance_km, v_duration,
     v_ride.estimated_fare, v_fare);

  perform private.send_push(v_ride.driver_id, 'Cambio de destino',
    'Tu pasajero quiere ir a ' || private.place_name(p_dest_address) || '. Toca para aceptar o rechazar.',
    jsonb_build_object('ride_id', p_ride_id, 'kind', 'destination_change'));

  return v_ride;
end;
$$;

create function public.cancel_destination_change(p_ride_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.rides where id = p_ride_id and passenger_id = (select auth.uid())
  ) then
    raise exception 'Viaje no encontrado' using errcode = 'P0002';
  end if;

  update public.ride_destination_changes
  set status = 'cancelled', resolved_at = now()
  where ride_id = p_ride_id and status = 'pending';
end;
$$;

create function public.respond_destination_change(p_change_id uuid, p_accept boolean)
returns public.ride_destination_changes
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_change public.ride_destination_changes;
  v_ride public.rides;
begin
  select * into v_change from public.ride_destination_changes
  where id = p_change_id
  for update;
  if not found then
    raise exception 'Solicitud no encontrada' using errcode = 'P0002';
  end if;

  select * into v_ride from public.rides
  where id = v_change.ride_id and driver_id = (select auth.uid())
  for update;
  if not found then
    raise exception 'Solicitud no encontrada' using errcode = 'P0002';
  end if;
  if v_change.status <> 'pending' then
    raise exception 'El pasajero ya cambió o canceló esta solicitud' using errcode = 'P0001';
  end if;
  if v_ride.status not in ('accepted', 'arriving', 'in_progress') then
    raise exception 'Este viaje ya no se puede modificar' using errcode = 'P0001';
  end if;

  if p_accept then
    perform set_config('facilito.reroute', 'on', true);
    update public.rides
    set dest_lat = v_change.dest_lat,
        dest_lng = v_change.dest_lng,
        dest_location = private.make_point(v_change.dest_lat, v_change.dest_lng),
        dest_address = v_change.dest_address,
        distance_km = v_change.distance_km,
        duration_min = v_change.duration_min,
        estimated_fare = v_change.new_fare
    where id = v_ride.id;
    perform set_config('facilito.reroute', 'off', true);
  end if;

  update public.ride_destination_changes
  set status = case when p_accept then 'accepted' else 'rejected' end::public.destination_change_status,
      resolved_at = now()
  where id = p_change_id
  returning * into v_change;

  perform private.send_push(v_ride.passenger_id,
    case when p_accept then 'Tu conductor aceptó el nuevo destino' else 'Tu conductor rechazó el cambio de destino' end,
    case when p_accept then 'Vamos a ' || private.place_name(v_change.dest_address) || '.'
         else 'El viaje sigue hacia el destino original.' end,
    jsonb_build_object('ride_id', v_ride.id, 'kind', 'destination_change'));

  return v_change;
end;
$$;

revoke execute on function public.cancel_destination_change(uuid) from public, anon;
revoke execute on function public.respond_destination_change(uuid, boolean) from public, anon;
grant execute on function public.cancel_destination_change(uuid) to authenticated;
grant execute on function public.respond_destination_change(uuid, boolean) to authenticated;
