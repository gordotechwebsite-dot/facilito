-- Facilito · Ciudades donde opera la plataforma

create table public.cities (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name text not null unique,
  department text not null default 'Boyacá',
  bounds extensions.geometry(Polygon, 4326) not null,
  center extensions.geography(Point, 4326) not null,
  base_fare numeric(12, 2) not null check (base_fare >= 0),
  per_km_rate numeric(12, 2) not null check (per_km_rate >= 0),
  per_min_rate numeric(12, 2) not null check (per_min_rate >= 0),
  minimum_fare numeric(12, 2) not null default 0 check (minimum_fare >= 0),
  commission_percentage numeric(5, 2) not null check (commission_percentage between 0 and 100),
  is_active boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint cities_bounds_valid check (extensions.st_isvalid(bounds))
);

comment on table public.cities is 'Ciudades de operación con su polígono urbano y tarifas.';
comment on column public.cities.bounds is 'Polígono de cobertura (WGS84). Los viajes deben iniciar dentro de él.';
comment on column public.cities.commission_percentage is 'Porcentaje de la tarifa que se descuenta al conductor por viaje.';

create index cities_bounds_gix on public.cities using gist (bounds);

create trigger cities_set_updated_at
before update on public.cities
for each row execute function private.set_updated_at();

alter table public.cities enable row level security;

revoke all on public.cities from anon, authenticated;
grant select on public.cities to anon, authenticated;
grant insert, update, delete on public.cities to authenticated;

create policy "Cualquiera ve las ciudades activas"
on public.cities for select
to anon, authenticated
using (is_active);

create policy "Admin ve todas las ciudades"
on public.cities for select
to authenticated
using ((select private.is_admin()));

create policy "Admin crea ciudades"
on public.cities for insert
to authenticated
with check ((select private.is_admin()));

create policy "Admin edita ciudades"
on public.cities for update
to authenticated
using ((select private.is_admin()))
with check ((select private.is_admin()));

create policy "Admin elimina ciudades"
on public.cities for delete
to authenticated
using ((select private.is_admin()));

-- Ciudad activa que contiene un punto (null si está fuera de cobertura).
create function private.city_for_point(p_lat double precision, p_lng double precision)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select c.id
  from public.cities c
  where c.is_active
    and extensions.st_intersects(
      c.bounds,
      extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)
    )
  limit 1;
$$;

-- Tarifa oficial: base + km + minutos, redondeada hacia arriba a $100 y nunca menor al mínimo.
create function private.calculate_fare(p_city_id uuid, p_distance_km numeric, p_duration_min numeric)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select greatest(
    ceil((c.base_fare + c.per_km_rate * p_distance_km + c.per_min_rate * p_duration_min) / 100) * 100,
    c.minimum_fare
  )
  from public.cities c
  where c.id = p_city_id;
$$;

revoke all on function private.city_for_point(double precision, double precision) from public, anon;
revoke all on function private.calculate_fare(uuid, numeric, numeric) from public, anon;
grant execute on function private.city_for_point(double precision, double precision) to authenticated, service_role;
grant execute on function private.calculate_fare(uuid, numeric, numeric) to authenticated, service_role;
