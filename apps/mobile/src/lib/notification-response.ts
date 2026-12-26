import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

const noResponse = (): Notifications.NotificationResponse | null => null;

/** Última notificación tocada; en web la API no existe. */
export const useLastNotificationResponse =
  Platform.OS === 'web' ? noResponse : Notifications.useLastNotificationResponse;
