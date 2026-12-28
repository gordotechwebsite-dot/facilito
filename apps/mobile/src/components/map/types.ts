import type { LatLng } from '@/lib/geo';

export type MapPillIcon = 'pickup' | 'destination';

export interface MapPillLabel {
  coordinate: LatLng;
  label: string;
  /** Muestra un ícono en lugar del texto. */
  icon?: MapPillIcon;
  onPress?: () => void;
}

export interface DarkMapProps {
  center: LatLng;
  userLocation?: LatLng | null;
  route?: { coordinates: LatLng[]; variant: 'preview' | 'active' } | null;
  pickup?: LatLng | null;
  destination?: LatLng | null;
  moto?: LatLng | null;
  /** Motos disponibles alrededor (solo decorativas en modo demostración). */
  nearbyMotos?: LatLng[];
  pills?: MapPillLabel[];
  /** Espacio inferior que tapan las tarjetas, para encuadrar la ruta. */
  bottomInset?: number;
  /** Espacio superior que tapan las tarjetas flotantes. */
  topInset?: number;
  /** Se llama cuando el usuario termina de mover el mapa (para fijar un punto con el pin central). */
  onCenterChange?: (center: LatLng) => void;
}
