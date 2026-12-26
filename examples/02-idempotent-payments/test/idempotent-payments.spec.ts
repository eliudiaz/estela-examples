import { Logger, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ChannelRegistry, IntegrationModule, Remember } from '@estela/nest';
import { captureTrail, expectNoLeak } from '@estela/nest/testing';
import request from 'supertest';
import { CapturePaymentFlow } from '../src/payments/capture-payment.flow';
import {
  ChargeActivator,
  PaymentAuditActivator,
  PaymentLedger,
} from '../src/payments/payment.activators';
import { PaymentsController } from '../src/payments/payments.controller';
import { paymentPrivacy } from '../src/payments/privacy';
import { SwappableIdempotencyStore } from '../src/payments/swappable-store';

const PAN = '4111111111111111';
const CVV = 'cvv-canary-9876';
const EMAIL = 'buyer@example.test';
const CARDHOLDER = 'Ada Lovelace';
const IDEMPOTENCY_KEY = 'pay-1001';

describe('02 idempotent payments', () => {
  let app: INestApplication;
  let ledger: PaymentLedger;
  let store: SwappableIdempotencyStore;
  const capture = captureTrail();

  beforeAll(async () => {
    store = new SwappableIdempotencyStore();
    const moduleRef = await Test.createTestingModule({
      imports: [
        IntegrationModule.forRoot(
          {
            channels: [
              { name: 'payments.capture', type: 'direct', privacy: 'card' },
              { name: 'payments.charge', type: 'direct', privacy: 'card' },
              { name: 'payments.audit', type: 'queue', capacity: 1_000, privacy: 'card' },
            ],
            inbound: { privacy: 'card' },
            idempotency: { enabled: true, store: capture.store(store) },
            privacy: paymentPrivacy,
            logging: { hops: true },
          },
          [CapturePaymentFlow],
        ),
      ],
      controllers: [PaymentsController],
      providers: [PaymentLedger, ChargeActivator, PaymentAuditActivator],
    }).compile();

    app = moduleRef.createNestApplication({ logger: capture.logger });
    Logger.overrideLogger(capture.logger);
    await app.init();
    ledger = app.get(PaymentLedger);
    capture.channel(app.get(ChannelRegistry), 'error.channel');
    capture.channel(app.get(ChannelRegistry), 'payments.audit');
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    ledger.reset();
  });

  const body = {
    paymentId: 'p-1001',
    amountCents: 2599,
    currency: 'MXN',
    pan: PAN,
    cvv: CVV,
    email: EMAIL,
    cardholder: CARDHOLDER,
  };

  it('charges once and replays the sealed answer for the same key', async () => {
    const first = await request(app.getHttpServer())
      .post('/payments')
      .set('idempotency-key', IDEMPOTENCY_KEY)
      .send(body)
      .expect(201);

    expect(first.body.status).toBe('ok');
    expect(first.body.result).toMatchObject({
      paymentId: 'p-1001',
      last4: '1111',
      authorization: `auth-${IDEMPOTENCY_KEY}`,
    });
    expect(ledger.chargeCalls).toBe(1);
    expect(ledger.lastChargePan).toBe(PAN);
    expect(ledger.audits[0]?.pan).not.toBe(PAN);
    expect(ledger.audits[0]?.pan.endsWith('1111')).toBe(true);

    const replay = await request(app.getHttpServer())
      .post('/payments')
      .set('idempotency-key', IDEMPOTENCY_KEY)
      .send(body)
      .expect(201);

    expect(replay.body.result).toEqual(first.body.result);
    expect(ledger.chargeCalls).toBe(1);
    expect(store.writes.some((write) => write.scope.startsWith('flow:'))).toBe(true);
    expect(store.writes.some((write) => write.scope.startsWith('activator:'))).toBe(true);
  });

  it('never writes PAN, CVV or payer PII to the trail', async () => {
    await request(app.getHttpServer())
      .post('/payments')
      .set('idempotency-key', 'pay-leak-check')
      .send({ ...body, paymentId: 'p-leak' })
      .expect(201);

    expect(ledger.charges.some((charge) => charge.paymentId === 'p-leak')).toBe(true);
    expectNoLeak(capture, [PAN, CVV, EMAIL, CARDHOLDER, IDEMPOTENCY_KEY, 'pay-leak-check']);
  });

  it('replays a sealed answer that never echoes the live PAN', async () => {
    const first = await request(app.getHttpServer())
      .post('/payments')
      .set('idempotency-key', 'pay-sealed')
      .send({ ...body, paymentId: 'p-sealed' })
      .expect(201);

    const replay = await request(app.getHttpServer())
      .post('/payments')
      .set('idempotency-key', 'pay-sealed')
      .send({ ...body, paymentId: 'p-sealed' })
      .expect(201);

    expect(Remember.Sealed).toBe('sealed');
    expect(replay.body.result).toEqual(first.body.result);
    expect(JSON.stringify(replay.body)).not.toContain(PAN);
    expect(JSON.stringify(replay.body)).not.toContain(CVV);
  });
});
