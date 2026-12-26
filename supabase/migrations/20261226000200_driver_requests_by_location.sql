-- Las solicitudes llegan al conductor por su ubicación actual, no solo por su ciudad de registro:
-- un conductor de Tunja que está trabajando en Duitama ve y acepta los viajes de Duitama.

create or replace function private.driver_can_take_request(p_city_id uuid, p_origin extensions.geography)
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
      and (
        d.city_id = p_city_id
        or extensions.st_dwithin(d.current_location, p_origin, 10000)
      )
  );
end;
$$;

revoke all on function private.driver_can_take_request(uuid, extensions.geography) from public, anon;
grant execute on function private.driver_can_take_request(uuid, extensions.geography) to authenticated, service_role;

drop policy "Conductor en línea ve solicitudes de su ciudad" on public.rides;

create policy "Conductor en línea ve solicitudes de su ciudad o cercanas"
on public.rides for select
to authenticated
using (status = 'searching' and private.driver_can_take_request(city_id, origin_location));

CREATE OR REPLACE FUNCTION public.accept_ride(p_ride_id uuid)
 RETURNS rides
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
    and (r.city_id = v_driver.city_id
         or extensions.st_dwithin(r.origin_location, v_driver.current_location, 10000))
    and r.passenger_id <> v_uid
  returning * into v_ride;

  if not found then
    raise exception 'El viaje ya no está disponible' using errcode = 'P0001';
  end if;
  return v_ride;
end;
$function$

;
