import { Injectable } from '@nestjs/common';
import type { IntegrationMessage } from '@estela/nest';
import type { PricedOrder, RoutedOrder } from './order.types';

export interface AuditRecord {
  orderId: string;
  traceId: string;
  correlationId: string;
  payload: PricedOrder;
}

export interface DomainEvent {
  routingKey: string;
  traceId: string;
  correlationId: string;
  payload: RoutedOrder;
}

export interface LedgerRecord {
  orderId: string;
  traceId: string;
  correlationId: string;
}

@Injectable()
export class OrderStore {
  readonly audits: AuditRecord[] = [];
  readonly events: DomainEvent[] = [];
  readonly fulfillments: RoutedOrder[] = [];
  readonly ledger: LedgerRecord[] = [];

  recordAudit(message: IntegrationMessage<PricedOrder>): void {
    this.audits.push({
      orderId: message.payload.orderId,
      traceId: message.headers.traceId,
      correlationId: message.headers.correlationId,
      payload: message.payload,
    });
  }

  recordEvent(routingKey: string, message: IntegrationMessage<RoutedOrder>): void {
    this.events.push({
      routingKey,
      traceId: message.headers.traceId,
      correlationId: message.headers.correlationId,
      payload: message.payload,
    });
  }

  recordFulfillment(order: RoutedOrder): void {
    this.fulfillments.push(order);
  }

  recordLedger(message: IntegrationMessage<RoutedOrder>): void {
    this.ledger.push({
      orderId: message.payload.orderId,
      traceId: message.headers.traceId,
      correlationId: message.headers.correlationId,
    });
  }

  reset(): void {
    this.audits.length = 0;
    this.events.length = 0;
    this.fulfillments.length = 0;
    this.ledger.length = 0;
  }
}
