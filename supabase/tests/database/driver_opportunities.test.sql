-- Oportunidades: bonos por metas de viajes. Ejecutar con: supabase test db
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

delete from driver_bonus_campaigns where not exists (select 1 from driver_bonus_awards a where a.campaign_id = driver_bonus_campaigns.id);
insert into driver_bonus_campaigns (title, target_rides, bonus_amount, starts_at, ends_at)
values ('Primer viaje', 1, 3000, now() - interval '1 hour', now() + interval '1 day');

select pg_temp.login(:conductor);
select throws_ok($$insert into driver_bonus_campaigns (title, target_rides, bonus_amount, starts_at, ends_at)
                   values ('Trampa', 1, 999999, now(), now() + interval '1 day')$$,
  '42501', null, 'el conductor no crea metas');
select is((select completed_rides from get_driver_opportunities() where title = 'Primer viaje'), 0,
  'la meta empieza en 0 viajes');

select set_config('role', 'postgres', true);
create temp table saldo as select credit_balance from driver_profiles where user_id = :conductor;
grant select on saldo to authenticated;
update driver_profiles set location_updated_at = now() where user_id = :conductor;

select pg_temp.login(:conductor);
select set_driver_online(true);
select pg_temp.login(:pasajero);
insert into rides (passenger_id, city_id, estimated_fare, origin_lat, origin_lng, origin_address, origin_location,
                   dest_lat, dest_lng, dest_address, dest_location, distance_km, duration_min, payment_method)
values (auth.uid(), (select id from cities limit 1), 0, 5.5353, -73.3678, 'Plaza de Bolívar', null,
        5.5530, -73.3550, 'UPTC', null, 3.2, 10, 'cash');
select pg_temp.login(:conductor);
select accept_ride((select id from rides where status = 'searching' and dest_address = 'UPTC'));
select update_ride_status((select id from rides where driver_id = auth.uid() and dest_address = 'UPTC'), 'arriving');
select update_ride_status((select id from rides where driver_id = auth.uid() and dest_address = 'UPTC'), 'in_progress');
select complete_ride((select id from rides where driver_id = auth.uid() and dest_address = 'UPTC'));

select is((select count(*)::int from wallet_transactions where driver_id = auth.uid() and type = 'bonus'
             and notes = 'Bono: Primer viaje' and status = 'approved'), 1,
  'al cumplir la meta se registra el bono aprobado');
select is((select awarded_at is not null from get_driver_opportunities() where title = 'Primer viaje'), true,
  'la meta aparece como lograda');
select is((select completed_rides from get_driver_opportunities() where title = 'Primer viaje'), 1,
  'el avance cuenta el viaje completado');
select ok((select credit_balance from driver_profiles where user_id = auth.uid())
          > (select credit_balance from saldo) - (select commission_amount from rides where driver_id = auth.uid() and dest_address = 'UPTC'),
  'el bono se suma al saldo de créditos');
select throws_ok($$insert into driver_bonus_awards (campaign_id, driver_id, wallet_transaction_id)
                   select id, auth.uid(), gen_random_uuid() from driver_bonus_campaigns limit 1$$,
  '42501', null, 'el conductor no registra bonos por su cuenta');

select * from finish();
rollback;
