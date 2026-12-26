import { IntegrationFlow, type FlowDefinition } from '@estela/nest';
import { isPlaceOrder, type PlaceOrderDto, type PricedOrder } from './order.types';

/**
 * Request/reply pipeline for `POST /orders`.
 *
 * `route` and `to` terminate a flow, so `reply()` sits before the terminating hop.
 * The HTTP caller is answered with the priced order; fulfillment continues on the
 * routed channel. A second flow (`archive-order`) shows `to()`.
 */
export const PlaceOrderFlow: FlowDefinition = {
  name: 'place-order',
  build: () =>
    IntegrationFlow.from('orders.place')
      .filter((payload) => isPlaceOrder(payload) && payload.qty > 0, {
        id: 'reject-empty',
        whenDropped: {
          reply: () => ({ status: 'rejected', reason: 'qty must be greater than zero' }),
        },
      })
      .transform(
        (payload) => {
          const order = payload as PlaceOrderDto;
          const priced: PricedOrder = {
            ...order,
            orderId: `ord-${order.customerId}-${order.sku}`,
            totalCents: order.qty * order.unitPriceCents,
            region: order.country === 'MX' ? 'domestic' : 'international',
          };
          return priced;
        },
        { id: 'price-order' },
      )
      .wireTap('orders.audit', { id: 'audit-copy' })
      .reply({ id: 'answer-caller' })
      .route(
        (payload) => {
          const order = payload as PricedOrder;
          return order.region === 'domestic' ? 'orders.domestic' : 'orders.international';
        },
        { id: 'route-by-region' },
      ),
};

export const ArchiveOrderFlow: FlowDefinition = {
  name: 'archive-order',
  build: () => IntegrationFlow.from('orders.archive').to('orders.ledger', { id: 'write-ledger' }),
};
