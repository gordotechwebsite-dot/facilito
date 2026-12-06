import { z } from 'zod';

import {
  CO_MOBILE_REGEX,
  CO_MOTORCYCLE_PLATE_REGEX,
  MAX_RIDE_DISTANCE_KM,
  MAX_TOPUP_AMOUNT,
  MIN_TOPUP_AMOUNT,
} from './constants';
import { APP_MODES, DRIVER_STATUSES, LICENSE_CATEGORIES, PAYMENT_METHODS } from './enums';

export const latitudeSchema = z.number().min(-90).max(90);
export const longitudeSchema = z.number().min(-180).max(180);

export const coordinatesSchema = z.object({
  lat: latitudeSchema,
  lng: longitudeSchema,
});

/** Acepta 3001234567, 573001234567 o +573001234567 y lo normaliza a +573001234567. */
export const phoneSchema = z
  .string()
  .trim()
  .transform((value) => value.replace(/[\s()-]/g, ''))
  .transform((value) => {
    if (value.startsWith('+')) return value;
    if (value.startsWith('57') && value.length === 12) return `+${value}`;
    return `+57${value}`;
  })
  .pipe(z.string().regex(CO_MOBILE_REGEX, 'Número de celular colombiano inválido'));

export const motorcyclePlateSchema = z
  .string()
  .trim()
  .transform((value) => value.replace(/[\s-]/g, '').toUpperCase())
  .pipe(z.string().regex(CO_MOTORCYCLE_PLATE_REGEX, 'Placa inválida (ejemplo: ABC12D)'));

export const profileUpdateSchema = z.object({
  full_name: z.string().trim().min(3, 'Escribe tu nombre completo').max(120),
  phone: phoneSchema.optional(),
  avatar_url: z.url().optional(),
  active_mode: z.enum(APP_MODES).optional(),
});
export type ProfileUpdateInput = z.infer<typeof profileUpdateSchema>;

const referencePhoneSchema = z
  .string()
  .trim()
  .regex(/^3\d{9}$/, 'Celular de 10 dígitos que empiece por 3');

/** Fecha `AAAA-MM-DD` válida que no esté en el futuro. */
const pastDateSchema = z.iso
  .date('Fecha inválida (DD/MM/AAAA)')
  .refine((value) => value >= '1940-01-01' && new Date(`${value}T00:00:00`) <= new Date(), {
    message: 'Fecha inválida (DD/MM/AAAA)',
  });

export const driverNameSchema = z.object({
  full_name: z.string().trim().min(5, 'Escribe tu nombre completo').max(120),
});

export const driverIdentitySchema = z.object({
  id_number: z
    .string()
    .trim()
    .regex(/^\d{6,10}$/, 'Número de cédula inválido'),
  id_issue_date: pastDateSchema,
});

export const driverContactSchema = z.object({
  contact_phone: phoneSchema,
  email: z.email('Correo electrónico inválido').trim().toLowerCase().max(120),
});

export const driverCitySchema = z.object({
  city_id: z.uuid('Elige tu ciudad'),
});

export const driverMotorcycleSchema = z.object({
  motorcycle_plate: motorcyclePlateSchema,
  motorcycle_brand: z.string().trim().min(2, 'Escribe la marca').max(40),
  motorcycle_model: z.string().trim().min(1, 'Escribe el modelo').max(40),
  motorcycle_year: z.coerce
    .number('Año inválido')
    .int('Año inválido')
    .min(1980, 'Año inválido')
    .max(new Date().getFullYear() + 1, 'Año inválido'),
  motorcycle_color: z.string().trim().min(3, 'Escribe el color').max(30),
});

export const driverLicenseSchema = z.object({
  license_number: z
    .string()
    .trim()
    .regex(/^\d{5,20}$/, 'Número de licencia inválido'),
  license_category: z.enum(LICENSE_CATEGORIES, 'Elige la categoría de tu licencia'),
});

export const driverReferencesSchema = z
  .object({
    reference1_name: z.string().trim().min(3, 'Escribe el nombre').max(120),
    reference1_phone: referencePhoneSchema,
    reference2_name: z.string().trim().min(3, 'Escribe el nombre').max(120),
    reference2_phone: referencePhoneSchema,
  })
  .refine((value) => value.reference1_phone !== value.reference2_phone, {
    message: 'Usa dos referencias distintas',
    path: ['reference2_phone'],
  });

export const driverConsentSchema = z.object({
  data_consent_accepted: z.literal(true, 'Debes autorizar el tratamiento de tus datos'),
});

/** Solicitud completa del conductor (sin fotos). La base de datos repite estas validaciones. */
export const driverRegistrationSchema = z.object({
  ...driverNameSchema.shape,
  ...driverIdentitySchema.shape,
  ...driverContactSchema.shape,
  ...driverCitySchema.shape,
  ...driverMotorcycleSchema.shape,
  ...driverLicenseSchema.shape,
  ...driverReferencesSchema.shape,
  ...driverConsentSchema.shape,
});
export type DriverRegistrationInput = z.infer<typeof driverRegistrationSchema>;

export const driverDocumentsSchema = z.object({
  id_front_url: z.string().min(1),
  id_back_url: z.string().min(1),
  selfie_url: z.string().min(1),
  license_url: z.string().min(1),
  property_card_url: z.string().min(1),
  soat_url: z.string().min(1),
  tecno_url: z.string().min(1),
  motorcycle_photo_url: z.string().min(1),
});
export type DriverDocumentsInput = z.infer<typeof driverDocumentsSchema>;

export const createRideSchema = z.object({
  origin_lat: latitudeSchema,
  origin_lng: longitudeSchema,
  origin_address: z.string().trim().min(3).max(200),
  dest_lat: latitudeSchema,
  dest_lng: longitudeSchema,
  dest_address: z.string().trim().min(3).max(200),
  distance_km: z.number().positive().max(MAX_RIDE_DISTANCE_KM),
  duration_min: z.number().min(0).max(240),
  payment_method: z.enum(PAYMENT_METHODS),
});
export type CreateRideInput = z.infer<typeof createRideSchema>;

export const walletTopupSchema = z.object({
  amount: z
    .number()
    .int()
    .min(MIN_TOPUP_AMOUNT, `La recarga mínima es de $${MIN_TOPUP_AMOUNT.toLocaleString('es-CO')}`)
    .max(MAX_TOPUP_AMOUNT),
  payment_method: z.enum(['nequi', 'bre_b']),
  payment_reference: z.string().trim().min(4, 'Escribe la referencia del pago').max(60),
  receipt_url: z.string().min(1, 'Adjunta el comprobante'),
});
export type WalletTopupInput = z.infer<typeof walletTopupSchema>;

export const adminDriverReviewSchema = z
  .object({
    driver_id: z.uuid(),
    status: z.enum(DRIVER_STATUSES).exclude(['pending_verification']),
    reason: z.string().trim().max(500).optional(),
    checklist: z.record(z.string(), z.boolean()).default({}),
  })
  .refine((value) => value.status === 'active' || Boolean(value.reason), {
    message: 'Indica el motivo',
    path: ['reason'],
  });
export type AdminDriverReviewInput = z.infer<typeof adminDriverReviewSchema>;

export const cityRatesSchema = z.object({
  base_fare: z.number().min(0),
  per_km_rate: z.number().min(0),
  per_min_rate: z.number().min(0),
  minimum_fare: z.number().min(0),
  commission_percentage: z.number().min(0).max(100),
  is_active: z.boolean(),
});
export type CityRatesInput = z.infer<typeof cityRatesSchema>;
