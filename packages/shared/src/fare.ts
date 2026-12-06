import { FARE_ROUNDING_STEP } from './constants';

export interface CityRates {
  base_fare: number;
  per_km_rate: number;
  per_min_rate: number;
  minimum_fare: number;
}

/** Espejo de `private.calculate_fare` en SQL; la tarifa oficial siempre la calcula la base de datos. */
export function calculateFare(rates: CityRates, distanceKm: number, durationMin: number): number {
  const raw = rates.base_fare + rates.per_km_rate * distanceKm + rates.per_min_rate * durationMin;
  const rounded = Math.ceil(raw / FARE_ROUNDING_STEP) * FARE_ROUNDING_STEP;
  return Math.max(rounded, rates.minimum_fare);
}

export function calculateCommission(fare: number, commissionPercentage: number): number {
  return Math.round((fare * commissionPercentage) / 100);
}

export function formatCOP(value: number): string {
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0,
  }).format(value);
}
