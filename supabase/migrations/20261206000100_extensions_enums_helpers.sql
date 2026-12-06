-- Facilito · Extensiones, tipos y utilidades base

create extension if not exists postgis with schema extensions;

-- Esquema privado: funciones auxiliares que NO se exponen por la API REST.
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated, service_role;

create type public.user_role as enum ('passenger', 'driver', 'admin');
create type public.app_mode as enum ('passenger', 'driver');
create type public.driver_status as enum ('pending', 'approved', 'rejected', 'suspended');
create type public.ride_status as enum (
  'searching', 'accepted', 'arriving', 'in_progress', 'completed', 'cancelled'
);
create type public.payment_method as enum ('cash', 'nequi', 'bre_b');
create type public.payment_status as enum ('pending', 'paid');
create type public.wallet_transaction_type as enum (
  'credit_topup', 'commission_deduction', 'bonus', 'adjustment'
);
create type public.wallet_payment_method as enum ('nequi', 'bre_b', 'cash_admin');
create type public.wallet_transaction_status as enum ('pending', 'approved', 'rejected');

create function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ¿El usuario autenticado es administrador?
create function private.is_admin()
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  return exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.role = 'admin'
  );
end;
$$;

-- Verdadero para administradores, service_role, migraciones y funciones SECURITY DEFINER.
-- Se usa en triggers de protección: debe ser SECURITY INVOKER para leer el rol real.
create function private.is_privileged()
returns boolean
language plpgsql
stable
set search_path = ''
as $$
begin
  return current_user not in ('anon', 'authenticated') or private.is_admin();
end;
$$;

create function private.make_point(p_lat double precision, p_lng double precision)
returns extensions.geography
language sql
immutable
strict
set search_path = ''
as $$
  select extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography;
$$;

revoke all on all functions in schema private from public, anon;
grant execute on function private.is_admin() to authenticated, service_role;
grant execute on function private.is_privileged() to authenticated, service_role;
grant execute on function private.make_point(double precision, double precision) to authenticated, service_role;
