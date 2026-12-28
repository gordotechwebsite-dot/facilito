import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { Platform } from 'react-native';

import { supabase } from './supabase';

const TASK = 'facilito-driver-location';
// Expo Go en iPhone no permite ubicación en segundo plano; solo la app de TestFlight/App Store.
const supported =
  Platform.OS !== 'web' && Constants.executionEnvironment !== ExecutionEnvironment.StoreClient;

if (supported) {
  TaskManager.defineTask<{ locations: Location.LocationObject[] }>(
    TASK,
    async ({ data, error }) => {
      const last = data?.locations?.at(-1);
      if (error || !last) return;
      const { data: auth } = await supabase.auth.getSession();
      if (!auth.session) {
        await Location.stopLocationUpdatesAsync(TASK).catch(() => {});
        return;
      }
      await supabase.rpc('update_driver_location', {
        p_lat: last.coords.latitude,
        p_lng: last.coords.longitude,
      });
    },
  );
}

/** Sigue enviando el GPS del conductor con la app en segundo plano (p. ej. navegando con Waze). */
export async function startDriverBackgroundLocation() {
  if (!supported) return;
  try {
    if (await Location.hasStartedLocationUpdatesAsync(TASK)) return;
    const fg = await Location.getForegroundPermissionsAsync();
    if (fg.status !== 'granted') return;
    const bg = await Location.requestBackgroundPermissionsAsync();
    if (bg.status !== 'granted') return;
    await Location.startLocationUpdatesAsync(TASK, {
      accuracy: Location.Accuracy.High,
      distanceInterval: 30,
      timeInterval: 10_000,
      activityType: Location.ActivityType.AutomotiveNavigation,
      pausesUpdatesAutomatically: false,
      showsBackgroundLocationIndicator: true,
      foregroundService: {
        notificationTitle: 'Facilito: estás en línea',
        notificationBody: 'Compartimos tu ubicación para asignarte viajes cercanos.',
        notificationColor: '#D4B886',
      },
    });
  } catch {
    // Sin permiso "Siempre" la app sigue enviando la ubicación mientras está abierta.
  }
}

export async function stopDriverBackgroundLocation() {
  if (!supported) return;
  try {
    if (await Location.hasStartedLocationUpdatesAsync(TASK)) {
      await Location.stopLocationUpdatesAsync(TASK);
    }
  } catch {
    // Nada que detener.
  }
}
