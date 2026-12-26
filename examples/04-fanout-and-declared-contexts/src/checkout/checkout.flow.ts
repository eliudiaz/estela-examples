import { IntegrationFlow, type FlowDefinition } from '@estela/nest';

export const StartCheckoutFlow: FlowDefinition = {
  name: 'start-checkout',
  build: () =>
    IntegrationFlow.from('checkout.start')
      .fanoutTo([{ channel: 'inventory.reserve' }, { channel: 'billing.authorize' }], {
        id: 'reserve-and-authorize',
      })
      .jumpTo([{ channel: 'fraud.check', timeoutMs: 2_000 }], { id: 'fraud-check' })
      .wireTap('checkout.audit', { id: 'audit-copy' })
      .publish('tenant.events', 'checkout.started', { id: 'announce' })
      .reply({ id: 'answer-caller', payload: 'jumpMerge' }),
};
