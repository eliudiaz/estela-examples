import { Module } from '@nestjs/common';
import { IntegrationModule } from '@estela/nest';
import { CapturePaymentFlow } from './payments/capture-payment.flow';
import {
  ChargeActivator,
  PaymentAuditActivator,
  PaymentLedger,
} from './payments/payment.activators';
import { PaymentsController } from './payments/payments.controller';
import { paymentPrivacy } from './payments/privacy';
import { SwappableIdempotencyStore } from './payments/swappable-store';

export const paymentStore = new SwappableIdempotencyStore();

@Module({
  imports: [
    IntegrationModule.forRoot(
      {
        channels: [
          { name: 'payments.capture', type: 'direct', privacy: 'card' },
          { name: 'payments.charge', type: 'direct', privacy: 'card' },
          { name: 'payments.audit', type: 'queue', capacity: 1_000, privacy: 'card' },
        ],
        inbound: { privacy: 'card' },
        idempotency: { enabled: true, store: paymentStore },
        privacy: paymentPrivacy,
      },
      [CapturePaymentFlow],
    ),
  ],
  controllers: [PaymentsController],
  providers: [PaymentLedger, ChargeActivator, PaymentAuditActivator],
})
export class AppModule {}
