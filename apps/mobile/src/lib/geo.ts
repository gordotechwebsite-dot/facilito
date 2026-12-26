import { MOTO_AVG_SPEED_KMH } from '@facilito/shared';

export interface LatLng {
  latitude: number;
  longitude: number;
}

export function haversineKm(a: LatLng, b: LatLng): number {
  const R = 6371;
  const dLat = ((b.latitude - a.latitude) * Math.PI) / 180;
  const dLng = ((b.longitude - a.longitude) * Math.PI) / 180;
  const lat1 = (a.latitude * Math.PI) / 180;
  const lat2 = (b.latitude * Math.PI) / 180;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Los primeros km son de ciudad; el resto de un viaje entre municipios va por carretera. */
const URBAN_KM = 5;
const HIGHWAY_SPEED_KMH = 50;

/** Minutos en moto para recorrer una distancia (mínimo 1). */
export function minutesForKm(km: number): number {
  const urban = Math.min(km, URBAN_KM);
  const highway = Math.max(0, km - URBAN_KM);
  const hours = urban / MOTO_AVG_SPEED_KMH + highway / HIGHWAY_SPEED_KMH;
  return Math.max(1, Math.ceil(hours * 60));
}

/** Decodifica una polilínea codificada de Google. */
export function decodePolyline(encoded: string): LatLng[] {
  const points: LatLng[] = [];
  let index = 0;
  let lat = 0;
  let lng = 0;
  while (index < encoded.length) {
    for (const axis of [0, 1]) {
      let result = 0;
      let shift = 0;
      let byte: number;
      do {
        byte = encoded.charCodeAt(index++) - 63;
        result |= (byte & 0x1f) << shift;
        shift += 5;
      } while (byte >= 0x20);
      const delta = result & 1 ? ~(result >> 1) : result >> 1;
      if (axis === 0) lat += delta;
      else lng += delta;
    }
    points.push({ latitude: lat / 1e5, longitude: lng / 1e5 });
  }
  return points;
}
