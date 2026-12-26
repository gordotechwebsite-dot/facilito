-- Chat del viaje entre pasajero y conductor. Ejecutar con: supabase test db
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(22);

create function pg_temp.login(p_user uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
end $$;

\set admin '\'00000000-0000-0000-0000-0000000000a1\''
\set pasajero '\'00000000-0000-0000-0000-0000000000b1\''
\set conductor '\'00000000-0000-0000-0000-0000000000c1\''
\set ajeno '\'00000000-0000-0000-0000-0000000000d9\''

insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data)
values ('00000000-0000-0000-0000-000000000000', :ajeno, 'authenticated', 'authenticated',
        'ajeno@facilito.test', '{"full_name":"Usuario Ajeno"}');

update driver_profiles set location_updated_at = now() where user_id = :conductor;
select pg_temp.login(:conductor);
select set_driver_online(true);
select pg_temp.login(:pasajero);
insert into rides (passenger_id, city_id, estimated_fare, origin_lat, origin_lng, origin_address, origin_location,
                   dest_lat, dest_lng, dest_address, dest_location, distance_km, duration_min, payment_method,
                   chat_reopened_at, chat_reopen_reason)
values (auth.uid(), (select id from cities limit 1), 0, 5.5353, -73.3678, 'Plaza de Bolívar', null,
        5.5530, -73.3550, 'UPTC', null, 3.2, 10, 'cash', now(), 'other');
select is((select chat_reopened_at from rides where passenger_id = auth.uid()), null,
  'el pasajero no puede crear un viaje con el chat ya reanudado');

select throws_ok($$select send_ride_message((select id from rides where passenger_id = auth.uid()), 'Hola')$$,
  'P0001', null, 'sin conductor asignado no hay chat');

select pg_temp.login(:conductor);
select accept_ride((select id from rides where status = 'searching'));

select lives_ok($$select send_ride_message((select id from rides where driver_id = auth.uid()), '  Ya voy  ')$$,
  'el conductor escribe apenas acepta');
select is((select body from ride_messages order by created_at desc limit 1), 'Ya voy', 'el mensaje se guarda sin espacios');

select pg_temp.login(:pasajero);
select is((select unread from get_my_chats() limit 1), 1, 'el pasajero tiene un mensaje sin leer');
select lives_ok($$select mark_ride_chat_read((select id from rides where passenger_id = auth.uid()))$$, 'marca como leído');
select is((select unread from get_my_chats() limit 1), 0, 'ya no tiene mensajes sin leer');
select lives_ok($$select send_ride_message((select id from rides where passenger_id = auth.uid()), 'Estoy afuera')$$,
  'el pasajero responde');
select throws_ok($$select send_ride_message((select id from rides where passenger_id = auth.uid()), '   ')$$,
  '22023', null, 'no se envían mensajes vacíos');
select throws_ok(format('select send_ride_message(%L, %L)', (select id from rides where passenger_id = auth.uid()), repeat('a', 501)),
  '22023', null, 'no se envían mensajes de más de 500 caracteres');
select throws_ok($$insert into ride_messages (ride_id, sender_id, body) values ((select id from rides limit 1), auth.uid(), 'x')$$,
  '42501', null, 'nadie inserta mensajes directo en la tabla');

select pg_temp.login(:ajeno);
select is((select count(*)::int from ride_messages), 0, 'un usuario ajeno no lee los mensajes');
select is((select count(*)::int from get_my_chats()), 0, 'un usuario ajeno no ve la conversación');
select throws_ok(format('select send_ride_message(%L, %L)', (select id from rides where passenger_id = :pasajero), 'Hola'),
  'P0001', null, 'un usuario ajeno no escribe');

select pg_temp.login(:admin);
select is((select count(*)::int from ride_messages), 2, 'el administrador lee todas las conversaciones');
select throws_ok(format('select send_ride_message(%L, %L)', (select id from rides where passenger_id = :pasajero), 'Hola'),
  'P0001', null, 'el administrador no escribe como participante');

-- Viaje terminado: queda archivado
select pg_temp.login(:conductor);
select update_ride_status((select id from rides where driver_id = auth.uid()), 'arriving');
select update_ride_status((select id from rides where driver_id = auth.uid()), 'in_progress');
select complete_ride((select id from rides where driver_id = auth.uid()));
select throws_ok($$select send_ride_message((select id from rides where driver_id = auth.uid()), 'Hola')$$,
  'P0001', null, 'al terminar el viaje el chat queda archivado');

select pg_temp.login(:pasajero);
select lives_ok($$select reopen_ride_chat((select id from rides where passenger_id = auth.uid()), 'forgotten_item')$$,
  'el pasajero reanuda por un objeto olvidado');
select throws_ok($$select reopen_ride_chat((select id from rides where passenger_id = auth.uid()), 'payment')$$,
  'P0001', null, 'no se reanuda dos veces');

select pg_temp.login(:conductor);
select lives_ok($$select send_ride_message((select id from rides where driver_id = auth.uid()), 'Lo tengo yo')$$,
  'el conductor responde en el chat reanudado');

-- Pasados 7 días ya no se puede escribir
select set_config('role', 'postgres', true);
update rides set completed_at = now() - interval '8 days' where passenger_id = :pasajero;
select pg_temp.login(:conductor);
select throws_ok($$select send_ride_message((select id from rides where driver_id = auth.uid()), 'Hola')$$,
  'P0001', null, 'pasados 7 días el chat vuelve a quedar archivado');
select is((select can_reopen from get_ride_chat((select id from rides where driver_id = auth.uid()))), false,
  'pasados 7 días no se ofrece reanudar');

select * from finish();
rollback;
