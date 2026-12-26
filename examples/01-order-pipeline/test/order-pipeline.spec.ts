import { type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ChannelRegistry, type IntegrationMessage } from '@estela/nest';
import { collect } from '@estela/nest/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { OrderStore } from '../src/orders/order.store';
import type { RoutedOrder } from '../src/orders/order.types';

async function waitUntil(predicate: () => boolean, timeoutMs = 2_000): Promise<void> {
  const started = Date.now();
  while (!predicate()) {
    if (Date.now() - started > timeoutMs) {
      throw new Error('condition not met before timeout');
    }
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}

describe('01 order pipeline', () => {
  let app: INestApplication;
  let store: OrderStore;
  let registry: ChannelRegistry;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();
    store = app.get(OrderStore);
    registry = app.get(ChannelRegistry);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    store.reset();
  });

  it('prices a domestic order, taps the audit queue and keeps the inbound trail', async () => {
    const events = collect(
      registry,
      'domain.events',
      (msg) => msg as IntegrationMessage<RoutedOrder>,
    );

    const response = await request(app.getHttpServer())
      .post('/orders')
      .set('x-trace-id', 'trace-mx-1')
      .set('x-correlation-id', 'corr-mx-1')
      .send({
        sku: 'SKU-1',
        qty: 2,
        unitPriceCents: 1500,
        country: 'MX',
        customerId: 'c-9',
      })
      .expect(201);

    expect(response.body.status).toBe('ok');
    expect(response.body.result).toMatchObject({
      orderId: 'ord-c-9-SKU-1',
      totalCents: 3000,
      region: 'domestic',
    });
    expect(response.body.traceId).toBe('trace-mx-1');
    expect(response.body.correlationId).toBe('corr-mx-1');

    await waitUntil(() => store.ledger.length === 1);

    expect(store.audits).toHaveLength(1);
    expect(store.audits[0]?.traceId).toBe('trace-mx-1');
    expect(store.audits[0]?.correlationId).toBe('corr-mx-1');
    expect(store.fulfillments[0]?.fulfillment).toBe('warehouse-mx');
    expect(store.events[0]?.routingKey).toBe('order.placed');
    expect(store.events[0]?.traceId).toBe('trace-mx-1');
    expect(store.ledger[0]?.correlationId).toBe('corr-mx-1');

    expect(store.audits[0]?.payload.orderId).toBe('ord-c-9-SKU-1');
    expect(events.received[0]?.headers.correlationId).toBe('corr-mx-1');
    events.unsubscribe();
  });

  it('routes an international order to the cross-border activator', async () => {
    await request(app.getHttpServer())
      .post('/orders')
      .set('x-trace-id', 'trace-us-1')
      .set('x-correlation-id', 'corr-us-1')
      .send({
        sku: 'SKU-9',
        qty: 1,
        unitPriceCents: 4200,
        country: 'US',
        customerId: 'c-2',
      })
      .expect(201);

    await waitUntil(() => store.fulfillments.length === 1);
    expect(store.fulfillments[0]?.fulfillment).toBe('cross-border');
    expect(store.events[0]?.traceId).toBe('trace-us-1');
  });

  it('answers the caller when the filter drops a zero-quantity order', async () => {
    const response = await request(app.getHttpServer())
      .post('/orders')
      .send({
        sku: 'SKU-1',
        qty: 0,
        unitPriceCents: 1500,
        country: 'MX',
        customerId: 'c-9',
      })
      .expect(201);

    expect(response.body.result).toEqual({
      status: 'rejected',
      reason: 'qty must be greater than zero',
    });
    expect(store.audits).toHaveLength(0);
    expect(store.fulfillments).toHaveLength(0);
  });
});
