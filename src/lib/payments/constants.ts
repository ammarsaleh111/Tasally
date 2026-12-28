export const PAYMENT_PROVIDERS = ["VF_CASH", "INSTAPAY"] as const;
export type PaymentProvider = (typeof PAYMENT_PROVIDERS)[number];

export const PAYMENT_ORDER_STATUSES = ["PENDING", "PAID", "EXPIRED"] as const;
export type PaymentOrderStatus = (typeof PAYMENT_ORDER_STATUSES)[number];

export const BASE_PRICE_EGP = "32.00";
export const BASE_AMOUNT_PIASTERS = 3200;
export const MIN_PIASTER_OFFSET = 1; // 32.01 EGP
export const MAX_PIASTER_OFFSET = 99; // 32.99 EGP
export const ORDER_TTL_MINUTES = 30;
export const RENEWAL_DAYS = 30;

// Transaction-level PostgreSQL advisory lock key for slot allocation & webhook matching
export const PAYMENT_ADVISORY_LOCK_KEY = 98421032;

export function formatPiastersToEgp(piasters: number): string {
  return (piasters / 100).toFixed(2);
}

export function getConfiguredPhoneNumber(): string | null {
  const value = process.env.PHONE_NUMBER?.trim();
  return value ? value : null;
}
