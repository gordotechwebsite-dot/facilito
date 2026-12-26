-- App con la que cada conductor navega hacia la recogida y el destino.
-- null = todavía no la ha elegido; la app se la pregunta en su primer viaje.
alter table public.driver_profiles
  add column nav_app text check (nav_app in ('waze', 'google', 'apple'));

comment on column public.driver_profiles.nav_app is
  'App de navegación preferida del conductor: waze, google o apple. null = aún no elige.';
