-- Verificación opcional del celular por SMS. Ejecutar con: supabase test db
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(5);

create function pg_temp.login(p_user uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
end $$;

\set pasajero '\'00000000-0000-0000-0000-0000000000b1\''

select ok((select phone_verified_at is not null from profiles where id = :pasajero),
  'los celulares ya confirmados en Auth quedan verificados');

select pg_temp.login(:pasajero);
select throws_ok($$update profiles set phone_verified_at = now() where id = '00000000-0000-0000-0000-0000000000b1'$$,
  '42501', null, 'el usuario no se marca verificado a sí mismo');
update profiles set phone = '+573001112233' where id = :pasajero;
select ok((select phone_verified_at is null from profiles where id = :pasajero),
  'cambiar el celular quita la verificación');

select set_config('role', 'postgres', true);
update auth.users set phone = '573004445566', phone_confirmed_at = now() where id = :pasajero;
select is((select phone from profiles where id = :pasajero), '+573004445566',
  'el celular confirmado por SMS pasa al perfil');
select ok((select phone_verified_at is not null from profiles where id = :pasajero),
  'el código SMS marca el celular como verificado');

select * from finish();
rollback;
