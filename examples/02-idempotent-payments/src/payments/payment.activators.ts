import { Injectable } from '@nestjs/common';
import { Remember, ServiceActivator, type IntegrationMessage } from '@estela/nest';
import { last4 } from './capture-payment.flow';
import type { CapturePaymentDto, CapturedPayment } from './payment.types';

@Injectable()
export class PaymentLedger {
  readonly charges: CapturedPayment[] = [];
  readonly audits: Array<{ paymentId: string; pan: string }> = [];
  lastChargePan: string | undefined;
  chargeCalls = 0;

  reset(): void {
    this.charges.length = 0;
    this.audits.length = 0;
    this.lastChargePan = undefined;
    this.chargeCalls = 0;
  }
}

@Injectable()
export class ChargeActivator {
  constructor(private readonly ledger: PaymentLedger) {}

  @ServiceActivator('payments.charge', { privacy: { use: 'card', remember: Remember.Sealed } })
  charge(
    payload: CapturePaymentDto,
    message: IntegrationMessage<CapturePaymentDto>,
  ): CapturedPayment {
    this.ledger.chargeCalls += 1;
    this.ledger.lastChargePan = payload.pan;
    const captured: CapturedPayment = {
      paymentId: payload.paymentId,
      amountCents: payload.amountCents,
      currency: payload.currency,
      authorization: `auth-${message.headers.idempotencyKey ?? payload.paymentId}`,
      last4: last4(payload.pan),
    };
    this.ledger.charges.push(captured);
    return captured;
  }
}

@Injectable()
export class PaymentAuditActivator {
  constructor(private readonly ledger: PaymentLedger) {}

  @ServiceActivator('payments.audit', { privacy: 'card' })
  record(payload: CapturePaymentDto): void {
    this.ledger.audits.push({ paymentId: payload.paymentId, pan: payload.pan });
  }
}
