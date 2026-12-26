import { IntegrationFlow, type FlowDefinition } from '@estela/nest';
import { isStartCheckout } from './checkout.types';

/**
 * HTTP request/reply enters `checkout.start`. The flow hands a valid command to
 * `checkout.run`, whose activator owns the saga. `to` terminates the pipeline;
 * the activator's return value is the request/reply answer.
 */
export const StartCheckoutFlow: FlowDefinition = {
  name: 'start-checkout',
  build: () =>
    IntegrationFlow.from('checkout.start')
      .filter((payload) => isStartCheckout(payload), {
        id: 'reject-invalid',
        whenDropped: {
          reply: () => ({
            status: 'rejected',
            reason: 'checkoutId, sku, qty and amountCents are required',
          }),
        },
      })
      .to('checkout.run', { id: 'run-saga' }),
};
