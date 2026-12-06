-- Facilito · Viajes

create table public.rides (
  id uuid primary key default gen_random_uuid(),
  passenger_id uuid not null references public.profiles (id),
  driver_id uuid references public.driver_profiles (user_id),
  city_id uuid not null references public.cities (id),
  origin_lat double precision not null check (origin_lat between -90 and 90),
  origin_lng double precision not null check (origin_lng between -180 and 180),
  origin_address text not null check (char_length(origin_address) between 3 and 200),
  origin_location extensions.geography(Point, 4326) not null,
  dest_lat double precision not null check (dest_lat between -90 and 90),
  dest_lng double precision not null check (dest_lng between -180 and 180),
  dest_address text not null check (char_length(dest_address) between 3 and 200),
  dest_location extensions.geography(Point, 4326) not null,
  distance_km numeric(8, 2) not null check (distance_km > 0 and distance_km <= 60),
  duration_min numeric(8, 2) not null default 0 check (duration_min between 0 and 240),
  estimated_fare numeric(12, 2) not null check (estimated_fare >= 0),
  final_fare numeric(12, 2) check (final_fare >= 0),
  commission_amount numeric(12, 2) check (commission_amount >= 0),
  payment_method public.payment_method not null default 'cash',
  payment_status public.payment_status not null default 'pending',
  status public.ride_status not null default 'searching',
  cancelled_by uuid references public.profiles (id),
  cancellation_reason text check (char_length(cancellation_reason) <= 300),
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  arriving_at timestamptz,
  started_at timestamptz,
  completed_at timestamptz,
  cancelled_at timestamptz,
  updated_at timestamptz not null default now(),
  constraint rides_passenger_is_not_driver check (driver_id is null or driver_id <> passenger_id),
  constraint rides_driver_required check (status in ('searching', 'cancelled') or driver_id is not null),
  constraint rides_completed_fields check (
    status <> 'completed'
    or (final_fare is not null and commission_amount is not null and completed_at is not null)
  )
);

comment on table public.rides is 'Solicitudes y viajes. Se crean por el pasajero; cambian de estado solo mediante funciones RPC.';
comment on column public.rides.distance_km is 'Distancia de ruta reportada por la app; validada contra la distancia en línea recta.';

create index rides_passenger_idx on public.rides (passenger_id, created_at desc);
create index rides_driver_idx on public.rides (driver_id, created_at desc);
create index rides_city_status_idx on public.rides (city_id, status);
create index rides_searching_origin_gix on public.rides using gist (origin_location) where status = 'searching';

-- Un pasajero solo puede tener un viaje activo; un conductor, uno asignado a la vez.
create unique index rides_one_active_per_passenger on public.rides (passenger_id)
  where status in ('searching', 'accepted', 'arriving', 'in_progress');
create unique index rides_one_active_per_driver on public.rides (driver_id)
  where status in ('accepted', 'arriving', 'in_progress');

create trigger rides_set_updated_at
before update on public.rides
for each row execute function private.set_updated_at();

-- Al crear: fija ciudad, ubicaciones y tarifa desde el servidor (nunca se confía en el cliente).
create function private.rides_before_insert()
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

  if not extensions.st_dwithin(
    extensions.st_setsrid(extensions.st_makepoint(new.dest_lng, new.dest_lat), 4326)::extensions.geography,
    v_city.bounds::extensions.geography,
    5000
  ) then
    raise exception 'El destino está fuera del área de cobertura de %', v_city.name using errcode = 'P0001';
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

create trigger rides_before_insert
before insert on public.rides
for each row execute function private.rides_before_insert();

-- Valida el flujo de estados y registra la hora de cada cambio.
create function private.rides_before_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (new.passenger_id, new.city_id, new.origin_lat, new.origin_lng, new.dest_lat, new.dest_lng,
      new.distance_km, new.duration_min, new.estimated_fare, new.created_at)
     is distinct from
     (old.passenger_id, old.city_id, old.origin_lat, old.origin_lng, old.dest_lat, old.dest_lng,
      old.distance_km, old.duration_min, old.estimated_fare, old.created_at) then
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

create trigger rides_before_update
before update on public.rides
for each row execute function private.rides_before_update();

alter table public.rides enable row level security;

revoke all on public.rides from anon, authenticated;
grant select, insert, update on public.rides to authenticated;

create policy "Pasajero ve sus viajes"
on public.rides for select
to authenticated
using (passenger_id = (select auth.uid()));

create policy "Conductor ve sus viajes asignados"
on public.rides for select
to authenticated
using (driver_id = (select auth.uid()));

create policy "Conductor en línea ve solicitudes de su ciudad"
on public.rides for select
to authenticated
using (status = 'searching' and private.is_online_driver_in_city(city_id));

create policy "Admin ve todos los viajes"
on public.rides for select
to authenticated
using ((select private.is_admin()));

create policy "Pasajero solicita viajes"
on public.rides for insert
to authenticated
with check (passenger_id = (select auth.uid()));

-- Los pasajeros y conductores cambian el estado mediante RPC (accept_ride, cancel_ride, etc.).
create policy "Admin edita viajes"
on public.rides for update
to authenticated
using ((select private.is_admin()))
with check ((select private.is_admin()));
