import * as Location from 'expo-location';
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

import type { LatLng } from './geo';
import { supabase } from './supabase';

/** Envía la ubicación del conductor al servidor mientras `enabled`. */
export function useDriverLocationBroadcast(enabled: boolean, initial: LatLng | null) {
  const [position, setPosition] = useState<LatLng | null>(initial);

  useEffect(() => {
    if (!enabled) return;
    let sub: Location.LocationSubscription | null = null;
    const send = (p: LatLng) => {
      setPosition(p);
      void supabase.rpc('update_driver_location', { p_lat: p.latitude, p_lng: p.longitude });
    };
    (async () => {
      const { status } = await Location.getForegroundPermissionsAsync();
      if (status !== 'granted' || Platform.OS === 'web') {
        if (initial) send(initial);
        return;
      }
      sub = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.High, timeInterval: 10_000, distanceInterval: 30 },
        (loc) => send(loc.coords),
      );
    })();
    return () => sub?.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled]);

  return position ?? initial;
}
