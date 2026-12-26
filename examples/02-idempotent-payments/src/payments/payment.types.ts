export interface CapturePaymentDto {
  paymentId: string;
  amountCents: number;
  currency: string;
  pan: string;
  cvv: string;
  email: string;
  cardholder: string;
}

export interface CapturedPayment {
  paymentId: string;
  amountCents: number;
  currency: string;
  authorization: string;
  last4: string;
}

export function isCapturePayment(payload: unknown): payload is CapturePaymentDto {
  if (typeof payload !== 'object' || payload === null) {
    return false;
  }
  const value = payload as Record<string, unknown>;
  return (
    typeof value.paymentId === 'string' &&
    typeof value.amountCents === 'number' &&
    typeof value.currency === 'string' &&
    typeof value.pan === 'string' &&
    typeof value.cvv === 'string' &&
    typeof value.email === 'string' &&
    typeof value.cardholder === 'string'
  );
}
