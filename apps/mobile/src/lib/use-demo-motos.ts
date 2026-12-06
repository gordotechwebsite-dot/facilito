import { useState } from 'react';

import { haversineKm, minutesForKm, type LatLng } from './geo';
import { useInterval } from './use-interval';

/** Motos de demostración: solo en desarrollo/Expo Go o con EXPO_PUBLIC_DEMO_MOTOS=true. */
export const DEMO_MOTOS_ENABLED = __DEV__ || process.env.EXPO_PUBLIC_DEMO_MOTOS === 'true';

const METERS_PER_DEGREE = 111_320;

interface DemoMoto {
  coordinate: LatLng;
  heading: number;
}

function offset(origin: LatLng, meters: number, heading: number): LatLng {
  const rad = (heading * Math.PI) / 180;
  return {
    latitude: origin.latitude + (meters * Math.cos(rad)) / METERS_PER_DEGREE,
    longitude:
      origin.longitude +
      (meters * Math.sin(rad)) / (METERS_PER_DEGREE * Math.cos((origin.latitude * Math.PI) / 180)),
  };
}

function spawn(center: LatLng): DemoMoto[] {
  const count = 3 + Math.round(Math.random());
  return Array.from({ length: count }, (_, i) => {
    const bearing = (360 / count) * i + Math.random() * 60;
    return {
      coordinate: offset(center, 250 + Math.random() * 750, bearing),
      heading: Math.random() * 360,
    };
  });
}

/** 3–4 motos que se mueven despacio a 250–1000 m del punto indicado. */
export function useDemoMotos(center: LatLng | null | undefined) {
  const [state, setState] = useState<{ anchor: LatLng; motos: DemoMoto[] } | null>(null);

  useInterval(
    () => {
      if (!center) return;
      setState((prev) => {
        if (!prev || haversineKm(prev.anchor, center) > 2) {
          return { anchor: center, motos: spawn(center) };
        }
        return {
          anchor: prev.anchor,
          motos: prev.motos.map((m) => {
            const heading = m.heading + (Math.random() - 0.5) * 50;
            let next = offset(m.coordinate, 12 + Math.random() * 18, heading);
            if (haversineKm(next, prev.anchor) > 1.2)
              next = offset(m.coordinate, 20, heading + 180);
            return { coordinate: next, heading };
          }),
        };
      });
    },
    3000,
    DEMO_MOTOS_ENABLED && Boolean(center),
  );

  const motos = DEMO_MOTOS_ENABLED && state ? state.motos.map((m) => m.coordinate) : [];
  const nearestKm =
    center && motos.length ? Math.min(...motos.map((m) => haversineKm(m, center))) : null;
  return { motos, etaMin: nearestKm === null ? null : minutesForKm(nearestKm * 1.35) };
}
