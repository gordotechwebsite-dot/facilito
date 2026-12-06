-- Facilito · Realtime: la app escucha cambios de viajes, ubicación del conductor y recargas.
-- Las suscripciones respetan las políticas RLS de cada tabla.

alter publication supabase_realtime add table public.rides, public.driver_profiles, public.wallet_transactions;
