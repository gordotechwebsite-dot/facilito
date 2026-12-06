export const USER_ROLES = ['passenger', 'driver', 'admin'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const APP_MODES = ['passenger', 'driver'] as const;
export type AppMode = (typeof APP_MODES)[number];

export const DRIVER_STATUSES = ['pending_verification', 'active', 'rejected', 'suspended'] as const;
export type DriverStatus = (typeof DRIVER_STATUSES)[number];

export const LICENSE_CATEGORIES = ['A1', 'A2'] as const;
export type LicenseCategory = (typeof LICENSE_CATEGORIES)[number];

export const RIDE_STATUSES = [
  'searching',
  'accepted',
  'arriving',
  'in_progress',
  'completed',
  'cancelled',
] as const;
export type RideStatus = (typeof RIDE_STATUSES)[number];

export const ACTIVE_RIDE_STATUSES = [
  'searching',
  'accepted',
  'arriving',
  'in_progress',
] as const satisfies readonly RideStatus[];

export const PAYMENT_METHODS = ['cash', 'nequi', 'bre_b'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const PAYMENT_STATUSES = ['pending', 'paid'] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const WALLET_TRANSACTION_TYPES = [
  'credit_topup',
  'commission_deduction',
  'bonus',
  'adjustment',
] as const;
export type WalletTransactionType = (typeof WALLET_TRANSACTION_TYPES)[number];

export const WALLET_PAYMENT_METHODS = ['nequi', 'bre_b', 'cash_admin'] as const;
export type WalletPaymentMethod = (typeof WALLET_PAYMENT_METHODS)[number];

export const WALLET_TRANSACTION_STATUSES = ['pending', 'approved', 'rejected'] as const;
export type WalletTransactionStatus = (typeof WALLET_TRANSACTION_STATUSES)[number];
