import type {
  DriverStatus,
  PaymentMethod,
  RideStatus,
  WalletPaymentMethod,
  WalletTransactionStatus,
  WalletTransactionType,
} from './enums';

export const APP_NAME = 'Facilito';
export const CURRENCY = 'COP';
export const LOCALE = 'es-CO';
export const TIMEZONE = 'America/Bogota';

export type CitySlug = 'tunja' | 'paipa' | 'duitama' | 'santa-rosa-de-viterbo' | 'sogamoso';

export interface CityInfo {
  slug: CitySlug;
  name: string;
  department: string;
  center: { lat: number; lng: number };
}

/** Debe coincidir con la migración de semillas de `public.cities`. */
export const CITIES: Record<CitySlug, CityInfo> = {
  tunja: {
    slug: 'tunja',
    name: 'Tunja',
    department: 'Boyacá',
    center: { lat: 5.5353, lng: -73.3678 },
  },
  paipa: {
    slug: 'paipa',
    name: 'Paipa',
    department: 'Boyacá',
    center: { lat: 5.78, lng: -73.1175 },
  },
  duitama: {
    slug: 'duitama',
    name: 'Duitama',
    department: 'Boyacá',
    center: { lat: 5.8289, lng: -73.0336 },
  },
  'santa-rosa-de-viterbo': {
    slug: 'santa-rosa-de-viterbo',
    name: 'Santa Rosa de Viterbo',
    department: 'Boyacá',
    center: { lat: 5.8747, lng: -72.9822 },
  },
  sogamoso: {
    slug: 'sogamoso',
    name: 'Sogamoso',
    department: 'Boyacá',
    center: { lat: 5.7167, lng: -72.9333 },
  },
};

export const CITY_SLUGS = Object.keys(CITIES) as CitySlug[];

/** Ciudades que puede elegir un conductor al registrarse. */
export const DRIVER_CITY_SLUGS: readonly CitySlug[] = ['duitama', 'tunja', 'sogamoso'];

/** Transiciones de estado permitidas para un viaje (espejo del trigger SQL). */
export const RIDE_STATUS_TRANSITIONS: Record<RideStatus, readonly RideStatus[]> = {
  searching: ['accepted', 'cancelled'],
  accepted: ['arriving', 'in_progress', 'cancelled'],
  arriving: ['in_progress', 'cancelled'],
  in_progress: ['completed', 'cancelled'],
  completed: [],
  cancelled: [],
};

export const RIDE_STATUS_LABELS: Record<RideStatus, string> = {
  searching: 'Buscando conductor',
  accepted: 'Conductor asignado',
  arriving: 'Conductor llegando',
  in_progress: 'En viaje',
  completed: 'Completado',
  cancelled: 'Cancelado',
};

export const DRIVER_STATUS_LABELS: Record<DriverStatus, string> = {
  pending_verification: 'En revisión',
  active: 'Activo',
  rejected: 'Rechazado',
  suspended: 'Suspendido',
};

/** Checklist interno del administrador. Las claves deben coincidir con `admin_review_driver`. */
export const DRIVER_VERIFICATION_CHECKLIST = [
  { key: 'police_rnmc', label: 'Antecedentes Policía Nacional y RNMC limpios' },
  { key: 'judicial', label: 'Consulta Rama Judicial sin procesos activos' },
  { key: 'simit', label: 'SIMIT sin comparendos críticos / suspensión' },
  { key: 'runt_documents', label: 'RUNT, Licencia A1/A2, SOAT y Tecno-mecánica vigentes' },
  {
    key: 'identity_moto',
    label: 'Identidad (selfie), estado de la moto y segundo casco verificados',
  },
] as const;
export type DriverChecklistKey = (typeof DRIVER_VERIFICATION_CHECKLIST)[number]['key'];

/** Fotos de la solicitud del conductor, en el orden en que se piden. */
export const DRIVER_DOCUMENTS = [
  { key: 'id_front_url', label: 'Cédula (frente)' },
  { key: 'id_back_url', label: 'Cédula (reverso)' },
  { key: 'selfie_url', label: 'Selfie con la cédula' },
  { key: 'license_url', label: 'Licencia de conducción' },
  { key: 'property_card_url', label: 'Tarjeta de propiedad' },
  { key: 'soat_url', label: 'SOAT' },
  { key: 'tecno_url', label: 'Revisión técnico-mecánica' },
  { key: 'motorcycle_photo_url', label: 'Foto de la moto con placa' },
] as const;
export type DriverDocumentKey = (typeof DRIVER_DOCUMENTS)[number]['key'];

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: 'Efectivo',
  nequi: 'Nequi',
  bre_b: 'Bre-B',
};

export const WALLET_PAYMENT_METHOD_LABELS: Record<WalletPaymentMethod, string> = {
  nequi: 'Nequi',
  bre_b: 'Bre-B',
  cash_admin: 'Efectivo (oficina)',
};

export const WALLET_TRANSACTION_TYPE_LABELS: Record<WalletTransactionType, string> = {
  credit_topup: 'Recarga de crédito',
  commission_deduction: 'Comisión por viaje',
  bonus: 'Bono',
  adjustment: 'Ajuste',
};

export const WALLET_TRANSACTION_STATUS_LABELS: Record<WalletTransactionStatus, string> = {
  pending: 'Pendiente',
  approved: 'Aprobada',
  rejected: 'Rechazada',
};

export const STORAGE_BUCKETS = {
  avatars: 'avatars',
  driverDocuments: 'driver-documents',
  paymentReceipts: 'payment-receipts',
} as const;

/** Celular colombiano en formato E.164: +57 seguido de 10 dígitos que empiezan por 3. */
export const CO_MOBILE_REGEX = /^\+573\d{9}$/;
/** Placa de motocicleta colombiana: 3 letras, 2 números y 1 letra (ej. ABC12D). */
export const CO_MOTORCYCLE_PLATE_REGEX = /^[A-Z]{3}\d{2}[A-Z]$/;

export const MIN_TOPUP_AMOUNT = 10_000;
export const MAX_TOPUP_AMOUNT = 2_000_000;
export const MAX_RIDE_DISTANCE_KM = 150;
export const FARE_ROUNDING_STEP = 100;

/** Velocidad urbana promedio en moto para estimar tiempos de llegada. */
export const MOTO_AVG_SPEED_KMH = 25;
/** Segundos que tiene un conductor para aceptar una solicitud entrante. */
export const INCOMING_RIDE_TIMEOUT_S = 20;

/**
 * Cuentas de la empresa para que los conductores recarguen créditos.
 * PENDIENTE: reemplazar por los datos reales de Facilito antes de publicar.
 */
export const COMPANY_PAYMENT_ACCOUNTS = {
  nequi: { label: 'Nequi', holder: 'Facilito S.A.S.', account: '3000000000' },
  bre_b: { label: 'Bre-B', holder: 'Facilito S.A.S.', account: '@facilito' },
} as const;

export const SUPPORT_EMERGENCY_NUMBER = '123';

/** Contacto de soporte (WhatsApp, formato internacional sin +). */
export const SUPPORT_WHATSAPP = '12082800527';
export const SUPPORT_EMAIL = 'contacto@logixgroup.co';
