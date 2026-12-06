-- Facilito · Datos base: ciudades de lanzamiento en Boyacá
-- Centro: Plaza de Bolívar / centro histórico de cada ciudad (WGS84).
-- Polígonos: perímetro urbano aproximado; ajústalo desde el panel o con la geometría oficial del POT/DANE.
-- Tarifas iniciales en COP (editables desde el panel de administración).

insert into public.cities
  (slug, name, department, center, bounds, base_fare, per_km_rate, per_min_rate, minimum_fare, commission_percentage, is_active)
values
  (
    'tunja', 'Tunja', 'Boyacá',
    extensions.st_setsrid(extensions.st_makepoint(-73.3678, 5.5353), 4326)::extensions.geography,
    extensions.st_geomfromtext(
      'POLYGON((-73.3900 5.4950, -73.3500 5.4950, -73.3300 5.5300, -73.3300 5.5800, -73.3650 5.5850, -73.3950 5.5450, -73.3900 5.4950))',
      4326
    ),
    2500, 900, 150, 4500, 10, true
  ),
  (
    'duitama', 'Duitama', 'Boyacá',
    extensions.st_setsrid(extensions.st_makepoint(-73.0336, 5.8289), 4326)::extensions.geography,
    extensions.st_geomfromtext(
      'POLYGON((-73.0700 5.8000, -73.0100 5.8000, -73.0000 5.8300, -73.0150 5.8550, -73.0600 5.8550, -73.0750 5.8300, -73.0700 5.8000))',
      4326
    ),
    2300, 850, 140, 4000, 10, true
  ),
  (
    'sogamoso', 'Sogamoso', 'Boyacá',
    extensions.st_setsrid(extensions.st_makepoint(-72.9333, 5.7167), 4326)::extensions.geography,
    extensions.st_geomfromtext(
      'POLYGON((-72.9650 5.6900, -72.9100 5.6900, -72.8950 5.7150, -72.9100 5.7450, -72.9550 5.7450, -72.9700 5.7150, -72.9650 5.6900))',
      4326
    ),
    2300, 850, 140, 4000, 10, true
  )
on conflict (slug) do update set
  name = excluded.name,
  department = excluded.department,
  center = excluded.center,
  bounds = excluded.bounds;
