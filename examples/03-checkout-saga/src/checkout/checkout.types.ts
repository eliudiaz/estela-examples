export type CheckoutState = 'PENDING' | 'RESERVED' | 'PAID' | 'CANCELLED';

export interface CheckoutRow {
  id: string;
  sku: string;
  qty: number;
  amountCents: number;
  state: CheckoutState;
  version: number;
  reservationId?: string;
  paymentId?: string;
}

export interface CheckoutContext {
  checkoutId: string;
  sku: string;
  qty: number;
  amountCents: number;
  idempotencyKey: string;
  reservationId?: string;
  paymentId?: string;
  state?: CheckoutState;
  failPayment?: boolean;
}

export interface CheckoutReply {
  checkoutId: string;
  state: CheckoutState;
  reservationId?: string;
  paymentId?: string;
}

export interface StartCheckoutDto {
  checkoutId: string;
  sku: string;
  qty: number;
  amountCents: number;
  failPayment?: boolean;
}

export function isStartCheckout(payload: unknown): payload is StartCheckoutDto {
  if (typeof payload !== 'object' || payload === null) {
    return false;
  }
  const value = payload as Record<string, unknown>;
  return (
    typeof value.checkoutId === 'string' &&
    typeof value.sku === 'string' &&
    typeof value.qty === 'number' &&
    value.qty > 0 &&
    typeof value.amountCents === 'number' &&
    value.amountCents > 0
  );
}
