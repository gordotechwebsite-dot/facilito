import * as Location from 'expo-location';
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

import type { LatLng } from './geo';
import { supabase } from './supabase';

/**
 * Envía la ubicación del conductor al servidor mientras `enabled`. Usa el GPS en seguimiento y,
 * mientras no llega, la ubicación actual de la app, para que las solicitudes cercanas le lleguen
 * desde el primer momento.
 */
export function useDriverLocationBroadcast(enabled: boolean, current: LatLng | null) {
  const [watched, setWatched] = useState<LatLng | null>(null);
  const position = watched ?? current;
  // Al llegar la primera ubicación (p. ej. tras dar el permiso) se reintenta el seguimiento.
  const hasCurrent = current !== null;

  useEffect(() => {
    if (!enabled || Platform.OS === 'web') return;
    let sub: Location.LocationSubscription | null = null;
    let cancelled = false;
    (async () => {
      const { status } = await Location.getForegroundPermissionsAsync();
      if (status !== 'granted' || cancelled) return;
      sub = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.High, timeInterval: 10_000, distanceInterval: 30 },
        ({ coords }) => setWatched({ latitude: coords.latitude, longitude: coords.longitude }),
      );
      if (cancelled) sub.remove();
    })();
    return () => {
      cancelled = true;
      sub?.remove();
    };
  }, [enabled, hasCurrent]);

  const lat = position?.latitude;
  const lng = position?.longitude;
  useEffect(() => {
    if (!enabled || lat === undefined || lng === undefined) return;
    void supabase.rpc('update_driver_location', { p_lat: lat, p_lng: lng });
  }, [enabled, lat, lng]);

  return position;
}
