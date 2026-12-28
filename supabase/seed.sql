-- Facilito · Datos de prueba SOLO para desarrollo local (`supabase db reset`).
-- Las ciudades se crean en la migración 20261206001000_seed_cities.sql.
-- Usuarios (contraseña: Facilito123!):
--   admin@facilito.test      → administrador
--   pasajero@facilito.test   → pasajero
--   conductor@facilito.test  → conductor aprobado en Tunja con $20.000 de crédito

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change, email_change_token_new
)
values
  ('00000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-0000000000a1', 'authenticated',
   'authenticated', 'admin@facilito.test', extensions.crypt('Facilito123!', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}', '{"full_name":"Admin Facilito","phone":"+573000000001"}',
   now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-0000000000b1', 'authenticated',
   'authenticated', 'pasajero@facilito.test', extensions.crypt('Facilito123!', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}', '{"full_name":"Laura Pasajera","phone":"+573000000002"}',
   now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-0000000000c1', 'authenticated',
   'authenticated', 'conductor@facilito.test', extensions.crypt('Facilito123!', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}', '{"full_name":"Carlos Conductor","phone":"+573000000003"}',
   now(), now(), '', '', '', '');

insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
select gen_random_uuid(), u.id, u.id::text,
       jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true),
       'email', now(), now(), now()
from auth.users u
where u.email like '%@facilito.test';

-- Celular confirmado para entrar con código SMS de prueba (123456, ver supabase/config.jsonc).
update auth.users set phone = '57' || case id
    when '00000000-0000-0000-0000-0000000000a1' then '3000000001'
    when '00000000-0000-0000-0000-0000000000b1' then '3000000002'
    else '3000000003' end,
  phone_confirmed_at = now()
where email like '%@facilito.test' and email <> 'otro@facilito.test';

update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-0000000000a1';

insert into public.driver_profiles (
  user_id, city_id, license_number, motorcycle_brand, motorcycle_model, motorcycle_plate,
  motorcycle_color, soat_url, tecno_url, license_url, selfie_url, id_number, id_issue_date,
  contact_phone, email, motorcycle_year, license_category, id_front_url, id_back_url,
  property_card_url, motorcycle_photo_url, reference1_name, reference1_phone, reference2_name,
  reference2_phone, data_consent_accepted, data_consent_accepted_at
)
select '00000000-0000-0000-0000-0000000000c1', c.id, '1049600000', 'Yamaha', 'FZ 2.0', 'TUN12A', 'Negro',
       '00000000-0000-0000-0000-0000000000c1/soat.pdf',
       '00000000-0000-0000-0000-0000000000c1/tecnomecanica.pdf',
       '00000000-0000-0000-0000-0000000000c1/licencia.jpg',
       '00000000-0000-0000-0000-0000000000c1/selfie.jpg',
       '1049600000', date '2012-05-14', '+573000000003', 'conductor@facilito.test', 2022, 'A2',
       '00000000-0000-0000-0000-0000000000c1/cedula-frente.jpg',
       '00000000-0000-0000-0000-0000000000c1/cedula-reverso.jpg',
       '00000000-0000-0000-0000-0000000000c1/tarjeta-propiedad.jpg',
       '00000000-0000-0000-0000-0000000000c1/moto.jpg',
       'Marta Gómez', '3001112233', 'Jorge Pérez', '3004445566', true, now()
from public.cities c where c.slug = 'tunja';

update public.driver_profiles
set status = 'active', reviewed_by = '00000000-0000-0000-0000-0000000000a1', reviewed_at = now(),
    current_location = private.make_point(5.5340, -73.3620),
    nequi_phone = '3000000003', bre_b_key = '@carlosfacilito'
where user_id = '00000000-0000-0000-0000-0000000000c1';

update public.profiles set role = 'driver' where id = '00000000-0000-0000-0000-0000000000c1';

insert into public.wallet_transactions (driver_id, type, amount, payment_method, payment_reference, status, approved_by, notes)
values ('00000000-0000-0000-0000-0000000000c1', 'credit_topup', 20000, 'cash_admin', 'SEED-0001', 'approved',
        '00000000-0000-0000-0000-0000000000a1', 'Crédito inicial de prueba');

-- Oportunidades de ejemplo para conductores.
insert into public.driver_bonus_campaigns (title, description, target_rides, bonus_amount, starts_at, ends_at, created_by)
values
  ('Meta semanal', 'Completa 20 viajes esta semana en cualquier ciudad.', 20, 20000,
   date_trunc('week', now()), date_trunc('week', now()) + interval '7 days', '00000000-0000-0000-0000-0000000000a1'),
  ('Reto del día', 'Completa 5 viajes hoy.', 5, 5000,
   date_trunc('day', now()), date_trunc('day', now()) + interval '1 day', '00000000-0000-0000-0000-0000000000a1');
