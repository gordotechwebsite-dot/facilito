import type { Database } from '@facilito/shared';

export const CHAT_ISSUE_LABELS: Record<Database['public']['Enums']['ride_chat_issue'], string> = {
  forgotten_item: 'Objeto olvidado',
  payment: 'Cobro',
  behavior: 'Conducta',
  other: 'Otro',
};

export const RIDE_PEOPLE =
  'passenger:profiles!rides_passenger_id_fkey(full_name, phone), driver:driver_profiles!rides_driver_id_fkey(motorcycle_plate, profile:profiles!driver_profiles_user_id_fkey(full_name, phone))' as const;
