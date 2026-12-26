import { Injectable } from '@nestjs/common';
import { ChannelRegistry, PubSub, ServiceActivator, type IntegrationMessage } from '@estela/nest';
import { OrderStore } from './order.store';
import type { PricedOrder, RoutedOrder } from './order.types';

@Injectable()
export class AuditActivator {
  constructor(private readonly store: OrderStore) {}

  @ServiceActivator('orders.audit')
  record(payload: PricedOrder, message: IntegrationMessage<PricedOrder>): void {
    this.store.recordAudit({ ...message, payload });
  }
}

@Injectable()
export class DomesticFulfillmentActivator {
  constructor(
    private readonly store: OrderStore,
    private readonly registry: ChannelRegistry,
  ) {}

  @ServiceActivator('orders.domestic')
  async fulfill(payload: PricedOrder, message: IntegrationMessage<PricedOrder>): Promise<void> {
    const routed: RoutedOrder = { ...payload, fulfillment: 'warehouse-mx' };
    this.store.recordFulfillment(routed);
    await this.registry.send('domain.events', routed, {
      routingKey: 'order.placed',
      traceId: message.headers.traceId,
      correlationId: message.headers.correlationId,
      causationId: message.headers.id,
    });
    await this.registry.send('orders.archive', routed, {
      traceId: message.headers.traceId,
      correlationId: message.headers.correlationId,
      causationId: message.headers.id,
    });
  }
}

@Injectable()
export class InternationalFulfillmentActivator {
  constructor(
    private readonly store: OrderStore,
    private readonly registry: ChannelRegistry,
  ) {}

  @ServiceActivator('orders.international')
  async fulfill(payload: PricedOrder, message: IntegrationMessage<PricedOrder>): Promise<void> {
    const routed: RoutedOrder = { ...payload, fulfillment: 'cross-border' };
    this.store.recordFulfillment(routed);
    await this.registry.send('domain.events', routed, {
      routingKey: 'order.placed',
      traceId: message.headers.traceId,
      correlationId: message.headers.correlationId,
      causationId: message.headers.id,
    });
    await this.registry.send('orders.archive', routed, {
      traceId: message.headers.traceId,
      correlationId: message.headers.correlationId,
      causationId: message.headers.id,
    });
  }
}

@Injectable()
export class OrderEventsActivator {
  constructor(private readonly store: OrderStore) {}

  @PubSub('domain.events', { routingKey: 'order.*' })
  onPlaced(payload: RoutedOrder, message: IntegrationMessage<RoutedOrder>): void {
    this.store.recordEvent(String(message.headers.routingKey ?? 'order.placed'), {
      ...message,
      payload,
    });
  }
}

@Injectable()
export class LedgerActivator {
  constructor(private readonly store: OrderStore) {}

  @ServiceActivator('orders.ledger')
  write(payload: RoutedOrder, message: IntegrationMessage<RoutedOrder>): void {
    this.store.recordLedger({ ...message, payload });
  }
}
