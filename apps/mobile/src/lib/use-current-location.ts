import * as Location from 'expo-location';
import { useEffect, useState } from 'react';

import { CITIES } from '@facilito/shared';

import type { LatLng } from './geo';

const FALLBACK: LatLng = { latitude: CITIES.tunja.center.lat, longitude: CITIES.tunja.center.lng };

/** Ubicación actual; si no hay permiso, usa el centro de Tunja. */
export function useCurrentLocation() {
  const [location, setLocation] = useState<LatLng | null>(null);
  const [permissionDenied, setPermissionDenied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== 'granted') {
          if (!cancelled) {
            setPermissionDenied(true);
            setLocation(FALLBACK);
          }
          return;
        }
        const last = await Location.getLastKnownPositionAsync();
        if (last && !cancelled) setLocation(last.coords);
        const current = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.High,
        });
        if (!cancelled) setLocation(current.coords);
      } catch {
        if (!cancelled) setLocation((prev) => prev ?? FALLBACK);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return { location, permissionDenied };
}
