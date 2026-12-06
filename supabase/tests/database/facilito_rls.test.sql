-- Pruebas de esquema, RLS y flujo de negocio. Ejecutar con: supabase test db
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(33);

create function pg_temp.login(p_user uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
end $$;

create function pg_temp.logout() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
end $$;

-- Usuarios de seed.sql
\set admin    '\'00000000-0000-0000-0000-0000000000a1\''
\set pasajero '\'00000000-0000-0000-0000-0000000000b1\''
\set conductor '\'00000000-0000-0000-0000-0000000000c1\''

-- Otro pasajero para probar aislamiento
insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data)
values ('00000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-0000000000d1',
        'authenticated', 'authenticated', 'otro@facilito.test', '{"full_name":"Otro Pasajero"}');

-- 1. Estructura
select has_table('public', 'cities', 'existe cities');
select has_table('public', 'profiles', 'existe profiles');
select has_table('public', 'driver_profiles', 'existe driver_profiles');
select has_table('public', 'rides', 'existe rides');
select has_table('public', 'wallet_transactions', 'existe wallet_transactions');
select is(
  (select count(*)::int from pg_tables where schemaname = 'public' and not rowsecurity),
  0, 'todas las tablas públicas tienen RLS');
select is(
  (select array_agg(slug order by slug) from cities where is_active),
  array['duitama', 'paipa', 'santa-rosa-de-viterbo', 'sogamoso', 'tunja'], 'semillas de las 5 ciudades');
select ok(
  (select private.city_for_point(5.5353, -73.3678) = (select id from cities where slug = 'tunja')),
  'el centro de Tunja cae en Tunja');

-- 2. Anónimo
set local role anon;
select is((select count(*)::int from cities), 5, 'anónimo ve ciudades activas');
select throws_ok('select count(*) from profiles', '42501', null, 'anónimo no puede leer perfiles');
reset role;

-- 3. Pasajero
select pg_temp.login(:pasajero);
select is((select count(*)::int from profiles), 1, 'pasajero solo ve su perfil');
select throws_ok($$update profiles set role = 'admin' where id = auth.uid()$$,
  '42501', null, 'pasajero no puede volverse admin');
select throws_ok($$update profiles set active_mode = 'driver' where id = auth.uid()$$,
  'P0001', null, 'pasajero no puede activar modo conductor');
select throws_ok(
  $$insert into rides (passenger_id, city_id, origin_lat, origin_lng, origin_address, dest_lat, dest_lng,
      dest_address, distance_km, duration_min, estimated_fare)
    values (auth.uid(), gen_random_uuid(), 4.7110, -74.0721, 'Bogotá', 4.7200, -74.0700, 'Bogotá', 2, 5, 1)$$,
  'P0001', null, 'no se puede pedir viaje fuera de cobertura');

insert into rides (passenger_id, city_id, origin_lat, origin_lng, origin_address, dest_lat, dest_lng,
                   dest_address, distance_km, duration_min, estimated_fare, status, payment_method)
values (auth.uid(), gen_random_uuid(), 5.5353, -73.3678, 'Plaza de Bolívar, Tunja',
        5.5530, -73.3550, 'UPTC, Tunja', 3, 10, 1, 'completed', 'cash');

select is((select estimated_fare from rides where passenger_id = auth.uid()), 6700.00::numeric,
  'la tarifa la calcula el servidor (2500 + 3×900 + 10×150)');
select is((select status::text from rides where passenger_id = auth.uid()), 'searching',
  'el viaje inicia buscando conductor aunque el cliente envíe otro estado');
select is((select count(*)::int from driver_profiles), 0, 'pasajero no ve conductores sin viaje activo');

-- 4. Aislamiento entre pasajeros
select pg_temp.login('00000000-0000-0000-0000-0000000000d1');
select is((select count(*)::int from rides), 0, 'otro pasajero no ve viajes ajenos');

-- 5. Conductor
select pg_temp.login(:conductor);
select throws_ok($$update driver_profiles set credit_balance = 999999 where user_id = auth.uid()$$,
  '42501', null, 'conductor no puede cambiar su saldo');
select is((select count(*)::int from rides where status = 'searching'), 0,
  'conductor desconectado no ve solicitudes');
select lives_ok($$select set_driver_online(true)$$, 'conductor con saldo se conecta');
select is((select count(*)::int from rides where status = 'searching'), 1,
  'conductor en línea ve solicitudes de su ciudad');
select lives_ok($$select accept_ride((select id from rides where status = 'searching'))$$,
  'conductor acepta el viaje');
select lives_ok($$select update_ride_status((select id from rides where driver_id = auth.uid()), 'in_progress')$$,
  'conductor inicia el viaje');
select lives_ok($$select complete_ride((select id from rides where driver_id = auth.uid()))$$,
  'conductor finaliza el viaje');
select is((select credit_balance from driver_profiles where user_id = auth.uid()), 19330.00::numeric,
  'se descontó la comisión del 10% (670) del saldo');

-- 6. Recargas
select throws_ok(
  $$insert into wallet_transactions (driver_id, type, amount, payment_method, payment_reference)
    values (auth.uid(), 'bonus', 50000, 'nequi', 'NEQ-1')$$,
  '42501', null, 'conductor no puede crearse bonos');
insert into wallet_transactions (driver_id, type, amount, payment_method, payment_reference, receipt_url)
values (auth.uid(), 'credit_topup', 30000, 'nequi', 'NEQ-123456', auth.uid() || '/recibo.jpg');
select is((select credit_balance from driver_profiles where user_id = auth.uid()), 19330.00::numeric,
  'una recarga pendiente no suma saldo');

-- 7. Administración
select throws_ok($$select admin_review_wallet_transaction((select id from wallet_transactions where status = 'pending'), true)$$,
  '42501', null, 'el conductor no puede aprobar su propia recarga');
select pg_temp.login(:admin);
select lives_ok($$select admin_review_wallet_transaction((select id from wallet_transactions where status = 'pending'), true)$$,
  'admin aprueba la recarga');
select is((select credit_balance from driver_profiles where user_id = :conductor), 49330.00::numeric,
  'la recarga aprobada suma al saldo');
select throws_ok($$update wallet_transactions set amount = 1 where type = 'credit_topup' and status = 'approved'$$,
  'P0001', null, 'las transacciones revisadas son inmutables');
select is((select count(*)::int from profiles), 4, 'admin ve todos los perfiles');

select * from finish();
rollback;
