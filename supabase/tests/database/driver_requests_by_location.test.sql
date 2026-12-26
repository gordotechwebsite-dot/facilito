-- Solicitudes por ubicación del conductor. Ejecutar con: supabase test db
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(7);

create function pg_temp.login(p_user uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
end $$;

\set pasajero '\'00000000-0000-0000-0000-0000000000b1\''
\set conductor '\'00000000-0000-0000-0000-0000000000c1\''

-- Conductor registrado en Tunja, en línea y todavía en Tunja.
update driver_profiles set location_updated_at = now() where user_id = :conductor;
select pg_temp.login(:conductor);
select set_driver_online(true);
select update_driver_location(5.5340, -73.3620);
select register_push_token('ExponentPushToken[conductor-req]', 'ios');

-- Solicitud con recogida en Duitama.
select pg_temp.login(:pasajero);
insert into rides (passenger_id, city_id, estimated_fare, origin_lat, origin_lng, origin_address, origin_location,
                   dest_lat, dest_lng, dest_address, dest_location, distance_km, duration_min, payment_method)
values (auth.uid(), (select id from cities where name = 'Duitama'), 0, 5.8289, -73.0336, 'Parque de Duitama', null,
        5.8350, -73.0250, 'Terminal de Duitama', null, 1.5, 5, 'cash');

select pg_temp.login(:conductor);
select is((select count(*)::int from rides where status = 'searching'), 0,
  'el conductor en Tunja no ve solicitudes de Duitama');
select throws_ok($$select accept_ride((select r.id from rides r where r.passenger_id = '00000000-0000-0000-0000-0000000000b1'::uuid
                                        and r.status = 'searching'))$$,
  'P0001', null, 'el conductor en Tunja no puede aceptar un viaje de Duitama');

-- El conductor se desplaza a Duitama.
select update_driver_location(5.8300, -73.0300);
select is((select count(*)::int from rides where status = 'searching'), 1,
  'el conductor que está en Duitama ve la solicitud aunque su ciudad sea Tunja');
reset role;
select ok(not exists(select 1 from net.http_request_queue
  where convert_from(body, 'utf8') like '%ExponentPushToken[conductor-req]%'),
  'al crearse, la solicitud no avisa al conductor que estaba en Tunja');
set local session_replication_role = replica;
update rides set created_at = now() - interval '2 minutes' where status = 'searching';
set local session_replication_role = origin;
select private.push_pending_ride_requests();
select ok(exists(select 1 from net.http_request_queue
  where convert_from(body, 'utf8')::jsonb @> '[{"to": "ExponentPushToken[conductor-req]", "data": {"kind": "ride_request"}}]'),
  'cada minuto se repite el aviso a los conductores cercanos mientras nadie acepta');
select pg_temp.login(:conductor);
select lives_ok($$select accept_ride((select id from rides where status = 'searching'))$$,
  'el conductor que está en Duitama acepta el viaje');
select is((select status::text from rides where driver_id = auth.uid()), 'accepted', 'el viaje quedó asignado');

select * from finish();
rollback;
