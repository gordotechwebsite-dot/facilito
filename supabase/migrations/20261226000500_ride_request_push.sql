-- Aviso push de solicitudes nuevas a los conductores en línea que pueden tomarlas (misma regla que
-- accept_ride: su ciudad o a 10 km de su ubicación). Mientras nadie la acepte, se repite cada minuto
-- durante 15 minutos para que el conductor la vea aunque no tenga la app abierta.

create function private.push_ride_request(p_ride public.rides)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_driver uuid;
  v_body text;
begin
  v_body := 'Recogida en ' || private.place_name(p_ride.origin_address) || ' · $' ||
    replace(to_char(round(p_ride.estimated_fare), 'FM999,999,999'), ',', '.');

  for v_driver in
    select d.user_id
    from public.driver_profiles d
    where d.status = 'active'
      and d.is_online
      and d.credit_balance > 0
      and d.user_id <> p_ride.passenger_id
      and (d.city_id = p_ride.city_id
           or extensions.st_dwithin(d.current_location, p_ride.origin_location, 10000))
      and not exists (
        select 1 from public.rides a
        where a.driver_id = d.user_id and a.status in ('accepted', 'arriving', 'in_progress')
      )
  loop
    perform private.send_push(
      v_driver,
      'Nuevo viaje',
      v_body,
      jsonb_build_object('ride_id', p_ride.id, 'kind', 'ride_request')
    );
  end loop;
end;
$$;

create function private.rides_push_new_request()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.push_ride_request(new);
  return null;
end;
$$;

create trigger rides_push_new_request
after insert on public.rides
for each row
when (new.status = 'searching')
execute function private.rides_push_new_request();

create function private.push_pending_ride_requests()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ride public.rides;
begin
  for v_ride in
    select * from public.rides r
    where r.status = 'searching'
      and r.created_at < now() - interval '50 seconds'
      and r.created_at > now() - interval '15 minutes'
  loop
    perform private.push_ride_request(v_ride);
  end loop;
end;
$$;

revoke all on function private.push_ride_request(public.rides) from public, anon, authenticated;
revoke all on function private.rides_push_new_request() from public, anon, authenticated;
revoke all on function private.push_pending_ride_requests() from public, anon, authenticated;

select cron.schedule('facilito-ride-requests', '* * * * *', 'select private.push_pending_ride_requests()');
