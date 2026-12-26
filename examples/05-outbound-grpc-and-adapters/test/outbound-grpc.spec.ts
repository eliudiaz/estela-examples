import { type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import {
  ChannelGraph,
  ChannelRegistry,
  OutboundGrpcError,
  OutboundGrpcGateway,
} from '@estela/nest';
import { createTestMessage } from '@estela/nest/testing';
import request from 'supertest';
import { memoryAmqp } from '../src/app.module';
import { AppModule } from '../src/app.module';
import { RabbitBridge } from '../src/adapters/rabbit.bridge';
import { RegionCatalog } from '../src/catalog/region-clients';

async function waitUntil(predicate: () => boolean, timeoutMs = 2_000): Promise<void> {
  const started = Date.now();
  while (!predicate()) {
    if (Date.now() - started > timeoutMs) {
      throw new Error('condition not met before timeout');
    }
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}

describe('05 outbound gRPC and adapters', () => {
  let app: INestApplication;
  let catalog: RegionCatalog;
  let rabbit: RabbitBridge;
  let grpc: OutboundGrpcGateway;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
    catalog = app.get(RegionCatalog);
    rabbit = app.get(RabbitBridge);
    grpc = app.get(OutboundGrpcGateway);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    catalog.reset();
    rabbit.inbox.length = 0;
    memoryAmqp.published.length = 0;
  });

  it('routes each message to the regional stub and stamps a deadline', async () => {
    const mx = await request(app.getHttpServer())
      .get('/projects/p-1')
      .set('x-region', 'mx')
      .expect(200);
    const us = await request(app.getHttpServer())
      .get('/projects/p-1')
      .set('x-region', 'us')
      .expect(200);

    expect(mx.body).toEqual({ id: 'p-1', region: 'mx', name: 'mx-project-p-1' });
    expect(us.body).toEqual({ id: 'p-1', region: 'us', name: 'us-project-p-1' });
    expect(catalog.calls.map((call) => call.region)).toEqual(['mx', 'us']);
    expect(catalog.calls.every((call) => call.timeoutMs === 1_500)).toBe(true);
    expect(catalog.calls.every((call) => call.deadline instanceof Date)).toBe(true);
  });

  it('fails resolveCall for an unknown region without invoking a stub', async () => {
    await expect(
      grpc.request('projects.get', {
        payload: { id: 'p-9' },
        headers: { idempotencyKey: 'project:eu:p-9', 'x-region': 'eu' },
      }),
    ).rejects.toBeInstanceOf(OutboundGrpcError);

    expect(catalog.calls).toHaveLength(0);
  });

  it('keeps a slow region from taking another region bulkhead', async () => {
    catalog.delayMs = 80;
    const slow = Promise.all([
      grpc.request('projects.get', {
        payload: { id: 'a' },
        headers: { idempotencyKey: 'project:mx:a', 'x-region': 'mx' },
      }),
      grpc.request('projects.get', {
        payload: { id: 'b' },
        headers: { idempotencyKey: 'project:mx:b', 'x-region': 'mx' },
      }),
    ]);
    const fast = grpc.request('projects.get', {
      payload: { id: 'z' },
      headers: { idempotencyKey: 'project:us:z', 'x-region': 'us' },
    });

    await expect(fast).resolves.toMatchObject({ region: 'us', id: 'z' });
    await slow;
    expect(catalog.calls.some((call) => call.region === 'us')).toBe(true);
  });

  it('bridges Rabbit inbound and outbound through the AMQP port', async () => {
    await memoryAmqp.deliver('catalog.in.q', { id: 'imported-1' });
    await waitUntil(() => rabbit.inbox.length === 1);
    expect(rabbit.inbox).toEqual([{ id: 'imported-1' }]);

    await request(app.getHttpServer()).post('/catalog/announce').send({ id: 'p-1' }).expect(201);
    expect(memoryAmqp.published.some((entry) => entry.queue === 'catalog.events.q')).toBe(true);
  });

  it('records the GraphQL inbound and the gRPC outbound on the live graph', async () => {
    const graph = app.get(ChannelGraph).snapshot(app.get(ChannelRegistry));
    const imported = graph.nodes.find((node) => node.channel === 'catalog.imported');
    expect(imported?.inbounds.some((inbound) => inbound.transport === 'graphql')).toBe(true);
    expect(grpc.bindings().some((binding) => binding.name === 'projects.get')).toBe(true);

    const inbound = createTestMessage({ id: 'gql-1' }, { traceId: 'trace-gql' });
    await app.get(ChannelRegistry).send('catalog.imported', inbound.payload, {
      traceId: inbound.headers.traceId,
    });
    await waitUntil(() => rabbit.inbox.some((item) => (item as { id?: string }).id === 'gql-1'));
  });
});
