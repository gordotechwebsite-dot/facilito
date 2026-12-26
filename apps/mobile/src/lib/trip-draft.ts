import { useSyncExternalStore } from 'react';

import type { LatLng } from './geo';

export interface DraftPlace {
  title: string;
  address: string;
  coordinate: LatLng;
  /** Recogida tomada del GPS: se actualiza sola cuando llega una ubicación más precisa. */
  auto?: boolean;
}

export type DraftTarget = 'pickup' | 'destination' | 'reroute';

interface DraftState {
  pickup: DraftPlace | null;
  destination: DraftPlace | null;
  /** Nuevo destino elegido durante un viaje activo. */
  reroute: DraftPlace | null;
}

let state: DraftState = { pickup: null, destination: null, reroute: null };
const listeners = new Set<() => void>();

export const tripDraft = {
  get: () => state,
  set(target: DraftTarget, place: DraftPlace | null) {
    state = { ...state, [target]: place };
    listeners.forEach((l) => l());
  },
  reset() {
    state = { pickup: null, destination: null, reroute: null };
    listeners.forEach((l) => l());
  },
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};

export function useTripDraft(): DraftState {
  return useSyncExternalStore(tripDraft.subscribe, tripDraft.get, tripDraft.get);
}
