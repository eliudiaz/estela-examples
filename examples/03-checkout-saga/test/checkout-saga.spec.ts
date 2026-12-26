import { type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ChannelRegistry, type IntegrationMessage } from '@estela/nest';
import { collect } from '@estela/nest/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { CheckoutLog } from '../src/checkout/checkout.activator';
import { CheckoutService } from '../src/checkout/checkout.service';
import type { CheckoutReply } from '../src/checkout/checkout.types';

async function waitUntil(predicate: () => boolean, timeoutMs = 2_000): Promise<void> {
  const started = Date.now();
  while (!predicate()) {
    if (Date.now() - started > timeoutMs) {
      throw new Error('condition not met before timeout');
    }
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}

describe('03 checkout saga', () => {
  let app: INestApplication;
  let checkout: CheckoutService;
  let log: CheckoutLog;
  let registry: ChannelRegistry;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
    checkout = app.get(CheckoutService);
    log = app.get(CheckoutLog);
    registry = app.get(ChannelRegistry);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    checkout.db.reset();
    log.reset();
  });

  it('reserves, charges and confirms, then notifies after commit', async () => {
    const events = collect(
      registry,
      'checkout.events',
      (msg) => msg as IntegrationMessage<CheckoutReply>,
    );

    const response = await request(app.getHttpServer())
      .post('/checkouts')
      .set('idempotency-key', 'chk-ok')
      .set('x-correlation-id', 'corr-chk-ok')
      .send({ checkoutId: 'chk-ok', sku: 'SKU-1', qty: 1, amountCents: 3000 })
      .expect(201);

    expect(response.body.status).toBe('ok');
    expect(response.body.result).toMatchObject({
      checkoutId: 'chk-ok',
      state: 'PAID',
      reservationId: 'rsv-chk-ok',
      paymentId: 'pay-chk-ok',
    });
    expect(response.body.correlationId).toBe('corr-chk-ok');
    expect(checkout.db.rows.get('chk-ok')?.state).toBe('PAID');
    expect(checkout.db.notifications).toEqual(['reserved:chk-ok', 'paid:chk-ok']);
    expect(checkout.locks.acquisitions[0]).toEqual([
      { namespace: 'checkout', key: 'chk-ok', mode: 'exclusive' },
    ]);

    await waitUntil(() => log.events.length === 1);
    expect(log.events[0]?.routingKey).toBe('checkout.paid');
    expect(log.events[0]?.correlationId).toBe('corr-chk-ok');
    expect(events.received[0]?.payload.state).toBe('PAID');
    events.unsubscribe();
  });

  it('replays the same idempotency key without charging twice', async () => {
    const payload = { checkoutId: 'chk-dup', sku: 'SKU-1', qty: 1, amountCents: 1800 };
    await request(app.getHttpServer())
      .post('/checkouts')
      .set('idempotency-key', 'chk-dup')
      .send(payload)
      .expect(201);
    await request(app.getHttpServer())
      .post('/checkouts')
      .set('idempotency-key', 'chk-dup')
      .send(payload)
      .expect(201);

    expect(checkout.db.paymentAttempts).toBe(1);
    expect(checkout.db.rows.get('chk-dup')?.state).toBe('PAID');
  });

  it('retries the reserve unit after a deadlock and then succeeds', async () => {
    checkout.db.failNextReserveWithDeadlock = true;
    const response = await request(app.getHttpServer())
      .post('/checkouts')
      .set('idempotency-key', 'chk-retry')
      .send({ checkoutId: 'chk-retry', sku: 'SKU-2', qty: 2, amountCents: 900 })
      .expect(201);

    expect(response.body.result.state).toBe('PAID');
    expect(checkout.db.notifications).toEqual(['reserved:chk-retry', 'paid:chk-retry']);
  });

  it('compensates the reservation when the payment processor declines', async () => {
    await request(app.getHttpServer())
      .post('/checkouts')
      .set('idempotency-key', 'chk-fail')
      .send({
        checkoutId: 'chk-fail',
        sku: 'SKU-3',
        qty: 1,
        amountCents: 500,
        failPayment: true,
      })
      .expect(500);

    expect(checkout.db.rows.get('chk-fail')?.state).toBe('CANCELLED');
    expect(checkout.db.rows.get('chk-fail')?.reservationId).toBeUndefined();
    expect(checkout.db.notifications).toEqual(['reserved:chk-fail']);
    expect(checkout.db.paymentAttempts).toBe(1);
  });
});
