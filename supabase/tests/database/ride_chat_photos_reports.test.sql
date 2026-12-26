-- Fotos en el chat del viaje y reporte de la conversación. Ejecutar con: supabase test db
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(12);

create function pg_temp.login(p_user uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
end $$;

\set pasajero '\'00000000-0000-0000-0000-0000000000b1\''
\set conductor '\'00000000-0000-0000-0000-0000000000c1\''
\set ajeno '\'00000000-0000-0000-0000-0000000000d8\''

insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data)
values ('00000000-0000-0000-0000-000000000000', :ajeno, 'authenticated', 'authenticated',
        'ajeno-fotos@facilito.test', '{"full_name":"Usuario Ajeno"}');

update rides set status = 'cancelled'
where (passenger_id = :pasajero or driver_id = :conductor)
  and status in ('searching', 'accepted', 'arriving', 'in_progress');
update driver_profiles set location_updated_at = now() where user_id = :conductor;
select pg_temp.login(:conductor);
select set_driver_online(true);
select pg_temp.login(:pasajero);
insert into rides (passenger_id, city_id, estimated_fare, origin_lat, origin_lng, origin_address, origin_location,
                   dest_lat, dest_lng, dest_address, dest_location, distance_km, duration_min, payment_method)
values (auth.uid(), (select id from cities limit 1), 0, 5.5353, -73.3678, 'Plaza de Bolívar', null,
        5.5530, -73.3550, 'UPTC', null, 3.2, 10, 'cash');
select pg_temp.login(:conductor);
select accept_ride((select id from rides where passenger_id = :pasajero and status = 'searching'));

reset role;
create temp table t as select id as ride_id from rides where passenger_id = :pasajero and status = 'accepted';
grant select on t to authenticated;

-- Fotos
select pg_temp.login(:conductor);
select lives_ok(
  format($$insert into storage.objects (bucket_id, name, owner_id)
           values ('ride-chat', '%s/%s-1.jpg', auth.uid()::text)$$, (select ride_id from t), :conductor),
  'el conductor sube una foto al chat de su viaje');

select throws_ok(
  format($$insert into storage.objects (bucket_id, name, owner_id)
           values ('ride-chat', '%s/%s-2.jpg', auth.uid()::text)$$, (select ride_id from t), :pasajero),
  '42501', null, 'no puede subirla con el nombre de otro usuario');

select pg_temp.login(:ajeno);
select throws_ok(
  format($$insert into storage.objects (bucket_id, name, owner_id)
           values ('ride-chat', '%s/%s-1.jpg', auth.uid()::text)$$, (select ride_id from t), :ajeno),
  '42501', null, 'alguien ajeno al viaje no sube fotos a su chat');
select is((select count(*)::int from storage.objects where bucket_id = 'ride-chat'), 0,
  'alguien ajeno no ve las fotos del chat');

select pg_temp.login(:pasajero);
select is((select count(*)::int from storage.objects where bucket_id = 'ride-chat'), 1,
  'el pasajero ve la foto del conductor');
select throws_ok(
  format($$select send_ride_photo('%s', '%s/%s-1.jpg')$$, (select ride_id from t), (select ride_id from t), :conductor),
  '22023', null, 'el pasajero no puede enviar como suya la foto del conductor');

select pg_temp.login(:conductor);
select is(
  (select image_path from send_ride_photo((select ride_id from t), (select ride_id from t) || '/' || :conductor || '-1.jpg')),
  (select ride_id from t) || '/' || :conductor || '-1.jpg',
  'el conductor envía la foto al chat');

select pg_temp.login(:pasajero);
select is((select last_body from get_my_chats() where ride_id = (select ride_id from t)), 'Foto',
  'la lista de chats muestra "Foto" para un mensaje sin texto');

-- Reporte
select pg_temp.login(:ajeno);
select throws_ok(format($$select report_ride_chat('%s')$$, (select ride_id from t)),
  'P0001', null, 'alguien ajeno no puede reportar el chat');

select pg_temp.login(:pasajero);
select isnt((select chat_reported_at from report_ride_chat((select ride_id from t))), null,
  'el pasajero reporta la conversación');
select is((select chat_reported_by from rides where id = (select ride_id from t)), :pasajero::uuid,
  'queda registrado quién la reportó');
select is((select body from ride_messages where ride_id = (select ride_id from t) and is_system
           order by created_at desc limit 1),
  'Conversación reportada al equipo de Facilito', 'el chat muestra que se reportó');

select * from finish();
rollback;
