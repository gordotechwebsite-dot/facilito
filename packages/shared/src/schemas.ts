import { z } from 'zod';

import {
  CO_MOBILE_REGEX,
  CO_MOTORCYCLE_PLATE_REGEX,
  MAX_RIDE_DISTANCE_KM,
  MAX_TOPUP_AMOUNT,
  MIN_TOPUP_AMOUNT,
} from './constants';
import { APP_MODES, DRIVER_STATUSES, PAYMENT_METHODS } from './enums';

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

export const driverRegistrationSchema = z.object({
  city_id: z.uuid('Elige tu ciudad'),
  license_number: z
    .string()
    .trim()
    .regex(/^\d{5,20}$/, 'Número de licencia inválido'),
  motorcycle_brand: z.string().trim().min(2).max(40),
  motorcycle_model: z.string().trim().min(1).max(40),
  motorcycle_plate: motorcyclePlateSchema,
  motorcycle_color: z.string().trim().min(3).max(30),
});
export type DriverRegistrationInput = z.infer<typeof driverRegistrationSchema>;

export const driverDocumentsSchema = z.object({
  soat_url: z.string().min(1),
  tecno_url: z.string().min(1),
  license_url: z.string().min(1),
  selfie_url: z.string().min(1),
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
    status: z.enum(DRIVER_STATUSES).exclude(['pending']),
    reason: z.string().trim().max(500).optional(),
  })
  .refine((value) => value.status === 'approved' || Boolean(value.reason), {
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
