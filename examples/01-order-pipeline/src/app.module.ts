import { Module } from '@nestjs/common';
import { IntegrationModule } from '@estela/nest';
import { ArchiveOrderFlow, PlaceOrderFlow } from './orders/place-order.flow';
import {
  AuditActivator,
  DomesticFulfillmentActivator,
  InternationalFulfillmentActivator,
  LedgerActivator,
  OrderEventsActivator,
} from './orders/order.activators';
import { OrderStore } from './orders/order.store';
import { OrdersController } from './orders/orders.controller';

@Module({
  imports: [
    IntegrationModule.forRoot(
      {
        channels: [
          { name: 'orders.place', type: 'direct' },
          { name: 'orders.audit', type: 'queue', capacity: 1_000 },
          { name: 'orders.domestic', type: 'direct' },
          { name: 'orders.international', type: 'direct' },
          { name: 'orders.archive', type: 'direct' },
          { name: 'orders.ledger', type: 'direct' },
          { name: 'domain.events', type: 'pubsub' },
        ],
        idempotency: { enabled: true },
      },
      [PlaceOrderFlow, ArchiveOrderFlow],
    ),
  ],
  controllers: [OrdersController],
  providers: [
    OrderStore,
    AuditActivator,
    DomesticFulfillmentActivator,
    InternationalFulfillmentActivator,
    OrderEventsActivator,
    LedgerActivator,
  ],
})
export class AppModule {}
