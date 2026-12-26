import { Linking, Platform, type ImageSourcePropType } from 'react-native';

import type { LatLng } from './geo';
import { supabase } from './supabase';

export type NavApp = 'waze' | 'google' | 'apple';

export interface NavAppInfo {
  value: NavApp;
  label: string;
  logo: ImageSourcePropType;
  /** Ancho / alto del logo. */
  aspect: number;
  /** Alto del logo dentro de un botón: los íconos cuadrados van más grandes que el logotipo. */
  height: number;
}

/** Apps disponibles en este celular (Apple Maps solo existe en iPhone). */
export const NAV_APPS: NavAppInfo[] = (
  [
    {
      value: 'waze',
      label: 'Waze',
      logo: require('@/assets/images/nav/waze.png'),
      aspect: 1,
      height: 30,
    },
    {
      value: 'google',
      label: 'Google Maps',
      logo: require('@/assets/images/nav/google-maps.png'),
      aspect: 69 / 96,
      height: 30,
    },
    {
      value: 'apple',
      label: 'Apple Maps',
      logo: require('@/assets/images/nav/apple-maps.png'),
      aspect: 313 / 96,
      height: 22,
    },
  ] satisfies NavAppInfo[]
).filter((app) => app.value !== 'apple' || Platform.OS === 'ios');

/** La app guardada del conductor, si existe en este celular. */
export function navAppInfo(value: string | null | undefined): NavAppInfo | null {
  return NAV_APPS.find((app) => app.value === value) ?? null;
}

/** Abre la navegación hacia un punto; si la app no está instalada, usa su versión web. */
export async function openNavigation(app: NavApp, { latitude: lat, longitude: lng }: LatLng) {
  const urls: Record<NavApp, [string, string]> = {
    waze: [
      `waze://?ll=${lat},${lng}&navigate=yes`,
      `https://waze.com/ul?ll=${lat},${lng}&navigate=yes`,
    ],
    google: [
      `comgooglemaps://?daddr=${lat},${lng}&directionsmode=driving`,
      `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=driving`,
    ],
    apple: [
      `maps://?daddr=${lat},${lng}&dirflg=d`,
      `https://maps.apple.com/?daddr=${lat},${lng}&dirflg=d`,
    ],
  };
  const [native, web] = urls[app];
  const installed = await Linking.canOpenURL(native).catch(() => false);
  await Linking.openURL(installed ? native : web);
}

export async function saveNavApp(userId: string, app: NavApp) {
  const { error } = await supabase
    .from('driver_profiles')
    .update({ nav_app: app })
    .eq('user_id', userId);
  if (error) throw error;
}
