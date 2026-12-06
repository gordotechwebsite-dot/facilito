import * as Location from 'expo-location';
import { Platform } from 'react-native';

import { decodePolyline, haversineKm, minutesForKm, type LatLng } from './geo';

const GOOGLE_KEY = process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY;
const IOS_BUNDLE_ID = 'co.facilito.app';

export const hasGoogleMaps = Boolean(GOOGLE_KEY);

export interface RouteResult {
  coordinates: LatLng[];
  distanceKm: number;
  durationMin: number;
}

export interface PlaceSuggestion {
  id: string;
  title: string;
  subtitle: string;
  /** Ya resuelto cuando viene del geocodificador local. */
  coordinate?: LatLng;
}

export interface ResolvedPlace {
  title: string;
  address: string;
  coordinate: LatLng;
}

function googleHeaders(fieldMask?: string): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    'X-Goog-Api-Key': GOOGLE_KEY ?? '',
    ...(Platform.OS === 'ios' ? { 'X-Ios-Bundle-Identifier': IOS_BUNDLE_ID } : {}),
    ...(fieldMask ? { 'X-Goog-FieldMask': fieldMask } : {}),
  };
}

function straightRoute(origin: LatLng, destination: LatLng): RouteResult {
  // Sin Google: aproximación de ruta urbana (línea recta × 1.35).
  const distanceKm = Math.max(0.2, haversineKm(origin, destination) * 1.35);
  return { coordinates: [origin, destination], distanceKm, durationMin: minutesForKm(distanceKm) };
}

async function computeGoogleRoute(
  origin: LatLng,
  destination: LatLng,
  travelMode: 'TWO_WHEELER' | 'DRIVE',
): Promise<RouteResult | null> {
  const toWaypoint = (p: LatLng) => ({
    location: { latLng: { latitude: p.latitude, longitude: p.longitude } },
  });
  const response = await fetch('https://routes.googleapis.com/directions/v2:computeRoutes', {
    method: 'POST',
    headers: googleHeaders('routes.distanceMeters,routes.duration,routes.polyline.encodedPolyline'),
    body: JSON.stringify({
      origin: toWaypoint(origin),
      destination: toWaypoint(destination),
      travelMode,
      languageCode: 'es-419',
      regionCode: 'CO',
    }),
  });
  if (!response.ok) return null;
  const json = (await response.json()) as {
    routes?: {
      distanceMeters?: number;
      duration?: string;
      polyline?: { encodedPolyline?: string };
    }[];
  };
  const route = json.routes?.[0];
  if (!route?.polyline?.encodedPolyline || !route.distanceMeters) return null;
  return {
    coordinates: decodePolyline(route.polyline.encodedPolyline),
    distanceKm: route.distanceMeters / 1000,
    durationMin: Math.max(1, Math.ceil(parseInt(route.duration ?? '0', 10) / 60)),
  };
}

/** Ruta real por calles (Google Routes API); si no hay clave o falla, aproximación local. */
export async function getRoute(origin: LatLng, destination: LatLng): Promise<RouteResult> {
  if (GOOGLE_KEY) {
    try {
      const route =
        (await computeGoogleRoute(origin, destination, 'TWO_WHEELER')) ??
        (await computeGoogleRoute(origin, destination, 'DRIVE'));
      if (route) return route;
    } catch {
      // Se usa la aproximación local.
    }
  }
  return straightRoute(origin, destination);
}

/** Zona de operación: Tunja, Paipa, Duitama, Santa Rosa de Viterbo, Sogamoso y las vías entre ellas. */
const SERVICE_REGION = {
  low: { latitude: 5.42, longitude: -73.5 },
  high: { latitude: 5.98, longitude: -72.82 },
};
const REGION_LABEL = 'Boyacá, Colombia';

const NEARBY_RADIUS_M = 7000;
const MAX_SUGGESTIONS = 8;

type PlacesRestriction =
  { circle: { center: LatLng; radius: number } } | { rectangle: typeof SERVICE_REGION };

async function googleAutocomplete(
  input: string,
  origin: LatLng,
  locationRestriction: PlacesRestriction,
): Promise<PlaceSuggestion[] | null> {
  const response = await fetch('https://places.googleapis.com/v1/places:autocomplete', {
    method: 'POST',
    headers: googleHeaders(),
    body: JSON.stringify({
      input,
      languageCode: 'es',
      includedRegionCodes: ['co'],
      locationRestriction,
      origin,
    }),
  });
  if (!response.ok) return null;
  const json = (await response.json()) as {
    suggestions?: {
      placePrediction?: {
        placeId: string;
        text?: { text: string };
        structuredFormat?: { mainText?: { text: string }; secondaryText?: { text: string } };
      };
    }[];
  };
  return (json.suggestions ?? [])
    .map((s) => s.placePrediction)
    .filter((p): p is NonNullable<typeof p> => Boolean(p))
    .map((p) => ({
      id: p.placeId,
      title: p.structuredFormat?.mainText?.text ?? p.text?.text ?? '',
      subtitle: p.structuredFormat?.secondaryText?.text ?? '',
    }));
}

/** Sugerencias de lugares en la zona de operación (Google Places API New o geocodificador local). */
export async function searchPlaces(query: string, near: LatLng): Promise<PlaceSuggestion[]> {
  const text = query.trim();
  if (text.length < 3) return [];

  if (GOOGLE_KEY) {
    try {
      // Primero la ciudad donde está el cliente; luego el resto de la zona de operación.
      const { low, high } = SERVICE_REGION;
      const nearInRegion =
        near.latitude >= low.latitude &&
        near.latitude <= high.latitude &&
        near.longitude >= low.longitude &&
        near.longitude <= high.longitude;
      const [nearby, region] = await Promise.all([
        nearInRegion
          ? googleAutocomplete(text, near, { circle: { center: near, radius: NEARBY_RADIUS_M } })
          : null,
        googleAutocomplete(text, near, { rectangle: SERVICE_REGION }),
      ]);
      if (nearby || region) {
        const merged = new Map<string, PlaceSuggestion>();
        for (const place of [...(nearby ?? []), ...(region ?? [])]) {
          if (!merged.has(place.id)) merged.set(place.id, place);
        }
        return [...merged.values()].slice(0, MAX_SUGGESTIONS);
      }
    } catch {
      // Se usa el geocodificador local.
    }
  }

  if (Platform.OS === 'web') {
    const { low, high } = SERVICE_REGION;
    const params = new URLSearchParams({
      format: 'jsonv2',
      limit: '6',
      countrycodes: 'co',
      q: text + ', ' + REGION_LABEL,
      viewbox: [low.longitude, high.latitude, high.longitude, low.latitude].join(','),
      bounded: '1',
    });
    const url = 'https://nominatim.openstreetmap.org/search?' + params.toString();
    const response = await fetch(url);
    if (!response.ok) return [];
    const json = (await response.json()) as {
      place_id: number;
      name?: string;
      display_name: string;
      lat: string;
      lon: string;
    }[];
    return json.map((r) => ({
      id: String(r.place_id),
      title: r.name || r.display_name.split(',')[0] || text,
      subtitle: r.display_name,
      coordinate: { latitude: Number(r.lat), longitude: Number(r.lon) },
    }));
  }

  const results = await Location.geocodeAsync(text + ', ' + REGION_LABEL);
  return results.slice(0, 5).map((r, i) => ({
    id: `geo-${i}-${r.latitude}`,
    title: text,
    subtitle: REGION_LABEL,
    coordinate: { latitude: r.latitude, longitude: r.longitude },
  }));
}

export async function resolvePlace(suggestion: PlaceSuggestion): Promise<ResolvedPlace | null> {
  if (suggestion.coordinate) {
    return {
      title: suggestion.title,
      address: suggestion.subtitle,
      coordinate: suggestion.coordinate,
    };
  }
  if (!GOOGLE_KEY) return null;
  const response = await fetch(
    `https://places.googleapis.com/v1/places/${suggestion.id}?languageCode=es`,
    {
      headers: googleHeaders('location,formattedAddress,displayName'),
    },
  );
  if (!response.ok) return null;
  const json = (await response.json()) as {
    location?: { latitude: number; longitude: number };
    formattedAddress?: string;
    displayName?: { text: string };
  };
  if (!json.location) return null;
  return {
    title: json.displayName?.text ?? suggestion.title,
    address: json.formattedAddress ?? suggestion.subtitle,
    coordinate: json.location,
  };
}

/** Dirección legible para un punto (Google Geocoding o geocodificador local). */
export async function reverseGeocode(point: LatLng): Promise<string> {
  const fallback = `${point.latitude.toFixed(5)}, ${point.longitude.toFixed(5)}`;
  try {
    if (GOOGLE_KEY) {
      const response = await fetch(
        `https://maps.googleapis.com/maps/api/geocode/json?latlng=${point.latitude},${point.longitude}&language=es&result_type=street_address|route|premise&key=${GOOGLE_KEY}`,
        { headers: Platform.OS === 'ios' ? { 'X-Ios-Bundle-Identifier': IOS_BUNDLE_ID } : {} },
      );
      const json = (await response.json()) as { results?: { formatted_address: string }[] };
      const address = json.results?.[0]?.formatted_address;
      if (address) return address.split(',').slice(0, 2).join(',').trim();
    }
    if (Platform.OS === 'web') {
      const response = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${point.latitude}&lon=${point.longitude}`,
      );
      const json = (await response.json()) as {
        address?: { road?: string; house_number?: string; suburb?: string };
      };
      const road = json.address?.road;
      if (road) return [road, json.address?.house_number].filter(Boolean).join(' ');
      return fallback;
    }
    const [place] = await Location.reverseGeocodeAsync(point);
    if (place) {
      return (
        [place.street ?? place.name, place.streetNumber].filter(Boolean).join(' ') ||
        place.district ||
        fallback
      );
    }
  } catch {
    // Se devuelve la coordenada.
  }
  return fallback;
}
