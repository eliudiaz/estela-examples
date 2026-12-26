import { type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ChannelRegistry, type IntegrationMessage } from '@estela/nest';
import { collect } from '@estela/nest/testing';
import { requestStore, tenantStore } from '../src/context/stores';
import type { StartCheckoutDto } from '../src/checkout/checkout.types';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { BranchLog } from '../src/checkout/checkout.activators';

async function waitUntil(predicate: () => boolean, timeoutMs = 2_000): Promise<void> {
  const started = Date.now();
  while (!predicate()) {
    if (Date.now() - started > timeoutMs) {
      throw new Error('condition not met before timeout');
    }
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}

describe('04 fanout and declared contexts', () => {
  let app: INestApplication;
  let log: BranchLog;
  let registry: ChannelRegistry;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
    log = app.get(BranchLog);
    registry = app.get(ChannelRegistry);
    // Start queue pumps outside any request ALS so `context: 'none'` is observable.
    await tenantStore.run({ 'x-tenant-id': 'warmup' }, () =>
      requestStore.run({ 'x-request-id': 'warmup' }, () =>
        registry.send('checkout.work', { checkoutId: 'warmup', sku: 'warmup', qty: 1 }),
      ),
    );
    await registry.send('metrics.sink', { name: 'warmup' });
    await waitUntil(() => log.queued.length === 1 && log.metricsCalls === 1);
    log.reset();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    log.reset();
  });

  it('runs fanout branches and a fraud jump, restoring tenant context on every hop', async () => {
    const events = collect(
      registry,
      'tenant.events',
      (msg) => msg as IntegrationMessage<StartCheckoutDto>,
    );

    const response = await request(app.getHttpServer())
      .post('/checkouts')
      .set('x-tenant-id', 'acme')
      .set('x-request-id', 'req-77')
      .send({ checkoutId: 'chk-77', sku: 'SKU-1', qty: 1 })
      .expect(201);

    expect(response.body.status).toBe('ok');
    expect(response.body.correlationId).toEqual(expect.any(String));
    expect(response.body.result.jumpReplies['fraud.check']).toMatchObject({
      branch: 'fraud',
      tenant: 'acme',
      requestId: 'req-77',
    });

    await waitUntil(() => log.audits.length === 1 && log.events.length === 1);
    expect(log.results.map((entry) => entry.branch).sort()).toEqual([
      'billing',
      'fraud',
      'inventory',
    ]);
    expect(log.results.every((entry) => entry.tenant === 'acme')).toBe(true);
    expect(log.audits[0]?.tenant).toBe('acme');
    expect(log.events[0]?.requestId).toBe('req-77');
    expect(events.received[0]?.payload.checkoutId).toBe('chk-77');
    events.unsubscribe();
  });

  it('restores tenant context behind a queue and leaves the metrics sink unrestored', async () => {
    await request(app.getHttpServer())
      .post('/checkouts/work')
      .set('x-tenant-id', 'globex')
      .set('x-request-id', 'req-88')
      .send({ checkoutId: 'chk-88', sku: 'SKU-2', qty: 3 })
      .expect(201);

    await waitUntil(() => log.queued.length === 1);
    expect(log.queued[0]).toMatchObject({
      tenant: 'globex',
      requestId: 'req-88',
      detail: 'chk-88',
    });

    const before = log.metricsCalls;
    expect(tenantStore.getStore()).toBeUndefined();
    await registry.send('metrics.sink', { name: 'checkout.enqueued' });
    await waitUntil(() => log.metricsCalls === before + 1);
    expect(log.lastMetricsTenant).toBeUndefined();
  });

  it('exposes the live topology as JSON and Mermaid', async () => {
    const graph = await request(app.getHttpServer()).get('/integration/graph').expect(200);
    expect(
      graph.body.nodes.some((node: { channel: string }) => node.channel === 'checkout.start'),
    ).toBe(true);
    expect(graph.body.flows.some((flow: { name: string }) => flow.name === 'start-checkout')).toBe(
      true,
    );

    const mermaid = await request(app.getHttpServer())
      .get('/integration/graph/mermaid')
      .expect(200);
    expect(mermaid.text).toContain('checkout.start');
    expect(mermaid.text).toContain('fraud.check');
  });
});
