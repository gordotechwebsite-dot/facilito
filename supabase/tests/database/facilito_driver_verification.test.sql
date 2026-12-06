-- Pruebas del registro y la verificación de conductores. Ejecutar con: supabase test db
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(28);

create function pg_temp.login(p_user uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
end $$;

\set admin '\'00000000-0000-0000-0000-0000000000a1\''
\set pasajero '\'00000000-0000-0000-0000-0000000000b1\''
\set aspirante '\'00000000-0000-0000-0000-0000000000e1\''

insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data)
values ('00000000-0000-0000-0000-000000000000', :aspirante,
        'authenticated', 'authenticated', 'aspirante@facilito.test', '{"full_name":"Pedro Aspirante"}');

create function pg_temp.register(p_consent boolean) returns void language sql as $$
  insert into public.driver_profiles (
    user_id, city_id, license_number, motorcycle_brand, motorcycle_model, motorcycle_plate,
    motorcycle_color, soat_url, tecno_url, license_url, selfie_url, id_number, id_issue_date,
    contact_phone, email, motorcycle_year, license_category, id_front_url, id_back_url,
    property_card_url, motorcycle_photo_url, reference1_name, reference1_phone, reference2_name,
    reference2_phone, data_consent_accepted, data_consent_accepted_at, status
  )
  select auth.uid(), (select id from public.cities where slug = 'duitama'), '7000001', 'Honda', 'CB 125F',
         'DUI34B', 'Rojo', 'e1/soat.jpg', 'e1/tecno.jpg', 'e1/licencia.jpg', 'e1/selfie.jpg', '7000001',
         date '2015-03-02', '+573001112233', 'aspirante@facilito.test', 2021, 'A2', 'e1/frente.jpg',
         'e1/reverso.jpg', 'e1/tarjeta.jpg', 'e1/moto.jpg', 'Ana Ruiz', '3004445566', 'Luis Mora',
         '3007778899', p_consent, timestamptz '2000-01-01', 'active';
$$;

-- 1. Registro y consentimiento
select pg_temp.login(:aspirante);
select throws_ok('select pg_temp.register(false)', 'P0001',
  'Debes autorizar el tratamiento de tus datos para continuar', 'sin autorización no hay registro');
select lives_ok('select pg_temp.register(true)', 'el aspirante se registra con autorización');
select is((select status from driver_profiles where user_id = auth.uid()), 'pending_verification'::driver_status,
  'el registro queda en revisión aunque el cliente pida active');
select ok((select data_consent_accepted_at > now() - interval '1 minute' from driver_profiles where user_id = auth.uid()),
  'la hora de la autorización la pone el servidor');

-- 2. Conductor en revisión: bloqueado
select throws_ok('select set_driver_online(true)', 'P0001', null, 'en revisión no se puede conectar');
select throws_ok($$select accept_ride(gen_random_uuid())$$, '42501', null, 'en revisión no puede aceptar viajes');
select throws_ok($$update driver_profiles set status = 'active' where user_id = auth.uid()$$, '42501', null,
  'el conductor no cambia su propio estado');
select throws_ok($$update driver_profiles set verification_checklist = '{"judicial": true}' where user_id = auth.uid()$$,
  '42501', null, 'el conductor no marca el checklist');
select throws_ok($$update driver_profiles set data_consent_accepted = false where user_id = auth.uid()$$,
  'P0001', null, 'la autorización no se revoca desde la app');
select throws_ok($$update profiles set active_mode = 'driver' where id = auth.uid()$$, 'P0001', null,
  'en revisión no activa el modo conductor');

-- 3. Revisión administrativa
select pg_temp.login(:pasajero);
select throws_ok(format('select admin_review_driver(%L, %L)', :aspirante, 'active'), '42501', null,
  'solo administradores revisan');

select pg_temp.login(:admin);
select throws_ok(format('select admin_review_driver(%L, %L)', :aspirante, 'rejected'), '22023', null,
  'rechazar exige motivo');
select throws_ok(format('select admin_review_driver(%L, %L, null, %L)', :aspirante, 'active',
  '{"police_rnmc": true, "judicial": true, "simit": true, "runt_documents": true}'), 'P0001', null,
  'aprobar exige las 5 verificaciones');
select throws_ok(format('select admin_review_driver(%L, %L)', :aspirante, 'pending_verification'), '22023', null,
  'en revisión no es un resultado válido');
select lives_ok(format('select admin_review_driver(%L, %L, null, %L)', :aspirante, 'active',
  '{"police_rnmc": true, "judicial": true, "simit": true, "runt_documents": true, "identity_moto": true}'),
  'el admin aprueba con el checklist completo');
select is((select status from driver_profiles where user_id = :aspirante), 'active'::driver_status,
  'el conductor aprobado queda active');

select pg_temp.login(:aspirante);
select throws_ok('select set_driver_online(true)', 'P0001', 'Saldo insuficiente: recarga crédito para conectarte',
  'active sin saldo pasa la verificación y solo lo frena el saldo');

select pg_temp.login(:admin);
select lives_ok(format('select admin_review_driver(%L, %L, %L)', :aspirante, 'suspended', 'Comparendo vigente'),
  'el admin suspende con motivo');
select pg_temp.login(:aspirante);
select throws_ok('select set_driver_online(true)', 'P0001', 'Tu cuenta de conductor aún no está aprobada',
  'suspendido no se puede conectar');
select throws_ok($$update driver_profiles set motorcycle_color = 'Azul' where user_id = auth.uid()$$, 'P0001', null,
  'suspendido no puede editar su solicitud');

-- 4. Correcciones vuelven a revisión y limpian el checklist
select pg_temp.login(:admin);
select lives_ok(format('select admin_review_driver(%L, %L, null, %L)', :aspirante, 'active',
  '{"police_rnmc": true, "judicial": true, "simit": true, "runt_documents": true, "identity_moto": true}'),
  'el admin reactiva al conductor');
select pg_temp.login(:aspirante);
select lives_ok($$update driver_profiles set motorcycle_color = 'AZUL' where user_id = auth.uid()$$,
  'el conductor activo corrige un dato');
select is((select verification_checklist from driver_profiles where user_id = :aspirante), '{}'::jsonb,
  'corregir datos limpia el checklist');

select pg_temp.login(:admin);
select lives_ok(format('select admin_review_driver(%L, %L, null, %L)', :aspirante, 'active',
  '{"police_rnmc": true, "judicial": true, "simit": true, "runt_documents": true, "identity_moto": true}'),
  'el admin aprueba la corrección');
select pg_temp.login(:aspirante);
select lives_ok($$update profiles set full_name = 'NOMBRE CORREGIDO' where id = auth.uid()$$,
  'el conductor cambia su nombre');
select is((select status from driver_profiles where user_id = :aspirante), 'pending_verification'::driver_status,
  'cambiar el nombre vuelve a revisión');
select is((select verification_checklist from driver_profiles where user_id = :aspirante), '{}'::jsonb,
  'cambiar el nombre limpia el checklist');

select is((select count(*)::int from pg_policies
  where tablename = 'driver_profiles' and policyname = 'Pasajero ve a su conductor durante el viaje'), 0,
  'el pasajero no lee la verificación del conductor');

select * from finish();
rollback;
