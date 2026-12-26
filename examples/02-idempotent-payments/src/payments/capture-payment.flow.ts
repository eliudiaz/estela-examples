import { IntegrationFlow, type FlowDefinition } from '@estela/nest';
import { isCapturePayment, type CapturePaymentDto } from './payment.types';

export const CapturePaymentFlow: FlowDefinition = {
  name: 'capture-payment',
  build: () =>
    IntegrationFlow.from('payments.capture', { privacy: 'card' })
      .filter((payload) => isCapturePayment(payload) && payload.amountCents > 0, {
        id: 'reject-invalid',
        whenDropped: {
          reply: () => ({ status: 'rejected', reason: 'amountCents must be greater than zero' }),
        },
      })
      .wireTap('payments.audit', { id: 'audit-copy' })
      .to('payments.charge', { id: 'charge' }),
};

export function last4(pan: CapturePaymentDto['pan']): string {
  return pan.slice(-4);
}
