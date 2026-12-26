import { useCallback, useEffect, useState } from 'react';

import type { RideDestinationChange } from '@facilito/shared';

import { supabase } from './supabase';
import { useInterval } from './use-interval';

/** Última solicitud de cambio de destino del viaje (Realtime + sondeo cada 5 s). */
export function useDestinationChange(rideId: string | undefined, enabled: boolean) {
  const [change, setChange] = useState<RideDestinationChange | null>(null);

  const load = useCallback(async () => {
    if (!rideId) return;
    const { data } = await supabase
      .from('ride_destination_changes')
      .select('*')
      .eq('ride_id', rideId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    setChange(data);
  }, [rideId]);

  useEffect(() => {
    if (!rideId || !enabled) return;
    const channel = supabase
      .channel(`ride-destination-${rideId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'ride_destination_changes',
          filter: `ride_id=eq.${rideId}`,
        },
        () => void load(),
      )
      .subscribe((state) => {
        if (state === 'SUBSCRIBED') void load();
      });
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [rideId, enabled, load]);

  useInterval(() => void load(), 5_000, Boolean(rideId) && enabled);

  return { change, reload: load };
}
