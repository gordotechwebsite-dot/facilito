import { useCallback, useEffect, useState } from 'react';

import type { Ride } from '@facilito/shared';

import { supabase } from './supabase';
import { useInterval } from './use-interval';

/** Viaje en tiempo real (Realtime + respaldo por sondeo cada 5 s). */
export function useRide(rideId: string | undefined) {
  const [ride, setRide] = useState<Ride | null>(null);

  const load = useCallback(async () => {
    if (!rideId) return;
    const { data } = await supabase.from('rides').select('*').eq('id', rideId).maybeSingle();
    if (data) setRide(data);
  }, [rideId]);

  useEffect(() => {
    if (!rideId) return;
    const channel = supabase
      .channel(`ride-${rideId}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'rides', filter: `id=eq.${rideId}` },
        (payload) => setRide(payload.new as Ride),
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [rideId]);

  useInterval(() => void load(), 5_000, Boolean(rideId));

  return { ride, reload: load, setRide };
}
