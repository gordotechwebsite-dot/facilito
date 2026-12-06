import AsyncStorage from '@react-native-async-storage/async-storage';

import type { PaymentMethod } from '@facilito/shared';

export type NavApp = 'apple' | 'google' | 'waze' | 'ask';

export interface Preferences {
  payment: PaymentMethod;
  navApp: NavApp;
}

const KEY = 'facilito.preferences';
const DEFAULTS: Preferences = { payment: 'cash', navApp: 'ask' };

export async function getPreferences(): Promise<Preferences> {
  const raw = await AsyncStorage.getItem(KEY).catch(() => null);
  return raw ? { ...DEFAULTS, ...(JSON.parse(raw) as Partial<Preferences>) } : DEFAULTS;
}

export async function setPreference<K extends keyof Preferences>(key: K, value: Preferences[K]) {
  const next = { ...(await getPreferences()), [key]: value };
  await AsyncStorage.setItem(KEY, JSON.stringify(next));
  return next;
}
