-- Pruebas de las funciones de la app móvil. Ejecutar con: supabase test db
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(24);

create function pg_temp.login(p_user uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
end $$;

\set pasajero '\'00000000-0000-0000-0000-0000000000b1\''
\set conductor '\'00000000-0000-0000-0000-0000000000c1\''

-- Otro pasajero sin relación con el viaje
insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data)
values ('00000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-0000000000d1',
        'authenticated', 'authenticated', 'otro@facilito.test', '{"full_name":"Otro Pasajero"}');

-- ETA del conductor más cercano
update driver_profiles set location_updated_at = now() where user_id = :conductor;
select pg_temp.login(:pasajero);
select is(nearest_driver_eta(5.5353, -73.3678), null, 'sin conductores en línea no hay ETA');
select pg_temp.login(:conductor);
select set_driver_online(true);
select pg_temp.login(:pasajero);
select ok(nearest_driver_eta(5.5353, -73.3678) between 1 and 10, 'ETA en minutos del conductor cercano');

-- Viaje de prueba
insert into rides (passenger_id, city_id, estimated_fare, origin_lat, origin_lng, origin_address, origin_location,
                   dest_lat, dest_lng, dest_address, dest_location, distance_km, duration_min, payment_method)
values (auth.uid(), (select id from cities limit 1), 0, 5.5353, -73.3678, 'Plaza de Bolívar', null,
        5.5530, -73.3550, 'UPTC · Avenida Central del Norte', null, 3.2, 10, 'nequi');

select is((select count(*)::int from get_ride_driver((select id from rides where passenger_id = auth.uid()))), 0,
  'sin conductor asignado no se exponen datos del conductor');

select pg_temp.login(:conductor);
select accept_ride((select id from rides where status = 'searching'));
select is((select full_name from get_ride_passenger((select id from rides where driver_id = auth.uid()))),
  'Laura Pasajera', 'el conductor ve el nombre de su pasajero');

select pg_temp.login(:pasajero);
select is((select nequi_phone from get_ride_driver((select id from rides where passenger_id = auth.uid()))),
  '3000000003', 'el pasajero ve la llave Nequi de su conductor');
select is((select motorcycle_plate from get_ride_driver((select id from rides where passenger_id = auth.uid()))),
  'TUN12A', 'el pasajero ve la placa de su conductor');

select pg_temp.login('00000000-0000-0000-0000-0000000000d1');
select is((select count(*)::int from get_ride_driver((select id from rides limit 1))), 0,
  'otro usuario no ve datos del conductor');
select throws_ok($$select update_ride_destination((select id from rides limit 1), 5.54, -73.36, 'Centro', 1.5, 5)$$,
  'P0002', null, 'otro usuario no puede cambiar el destino');

-- Cambio de destino
select pg_temp.login(:pasajero);
select lives_ok($$select update_ride_destination((select id from rides where passenger_id = auth.uid()),
  5.5450, -73.3600, 'Estadio · La Independencia', 2.0, 7)$$, 'el pasajero pide cambiar el destino');
select isnt((select dest_address from rides where passenger_id = auth.uid()), 'Estadio · La Independencia',
  'con conductor asignado el destino no cambia hasta que el conductor acepte');
select is((select count(*)::int from ride_destination_changes where status = 'pending'), 1,
  'el pasajero ve la solicitud pendiente');
select throws_ok($$select respond_destination_change((select id from ride_destination_changes where status = 'pending'), true)$$,
  'P0002', null, 'el pasajero no puede aceptar su propia solicitud');
select pg_temp.login(:conductor);
select is((select new_fare >= 4500 from ride_destination_changes where status = 'pending'), true,
  'el conductor ve la nueva tarifa propuesta');
select lives_ok($$select respond_destination_change((select id from ride_destination_changes where status = 'pending'), true)$$,
  'el conductor acepta el cambio de destino');
select pg_temp.login(:pasajero);
select is((select dest_address from rides where passenger_id = auth.uid()), 'Estadio · La Independencia',
  'el destino quedó actualizado');
select ok((select estimated_fare from rides where passenger_id = auth.uid()) >= 4500,
  'la tarifa se recalcula respetando la mínima');
update rides set dest_lat = 5.6 where passenger_id = auth.uid();
select is((select dest_lat from rides where passenger_id = auth.uid()), 5.5450::double precision,
  'el pasajero no puede cambiar el destino directamente');
select throws_ok($$select update_ride_destination((select id from rides where passenger_id = auth.uid()),
  6.2, -75.5, 'Medellín', 300, 300)$$, 'P0001', null, 'no se permite un destino fuera de cobertura');

-- Calificación
select throws_ok($$select rate_ride((select id from rides where passenger_id = auth.uid()), 5::smallint)$$,
  'P0001', null, 'no se califica un viaje sin terminar');
select pg_temp.login(:conductor);
select update_ride_status((select id from rides where driver_id = auth.uid()), 'arriving');
select update_ride_status((select id from rides where driver_id = auth.uid()), 'in_progress');
select complete_ride((select id from rides where driver_id = auth.uid()));
select pg_temp.login(:pasajero);
select lives_ok($$select rate_ride((select id from rides where passenger_id = auth.uid()), 4::smallint, 'Muy bien')$$,
  'el pasajero califica el viaje completado');
select throws_ok($$select rate_ride((select id from rides where passenger_id = auth.uid()), 5::smallint)$$,
  'P0001', null, 'un viaje solo se califica una vez');

-- Viajes entre ciudades
select pg_temp.login('00000000-0000-0000-0000-0000000000d1');
select ok(private.city_for_point(5.7800, -73.1175) = (select id from cities where slug = 'paipa'),
  'el centro de Paipa cae en Paipa');
select lives_ok($$insert into rides (passenger_id, city_id, estimated_fare, origin_lat, origin_lng, origin_address,
  origin_location, dest_lat, dest_lng, dest_address, dest_location, distance_km, duration_min, payment_method)
  values (auth.uid(), (select id from cities limit 1), 0, 5.5353, -73.3678, 'Plaza de Bolívar, Tunja', null,
          5.7167, -72.9333, 'Plaza de la Villa, Sogamoso', null, 75, 90, 'cash')$$,
  'se permite un viaje de Tunja a Sogamoso');
select throws_ok($$insert into rides (passenger_id, city_id, estimated_fare, origin_lat, origin_lng, origin_address,
  origin_location, dest_lat, dest_lng, dest_address, dest_location, distance_km, duration_min, payment_method)
  values (auth.uid(), (select id from cities limit 1), 0, 5.5353, -73.3678, 'Plaza de Bolívar, Tunja', null,
          4.7110, -74.0721, 'Bogotá', null, 140, 180, 'cash')$$,
  'P0001', null, 'no se permite un destino fuera de la zona de operación');

select * from finish();
rollback;
