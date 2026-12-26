# 05 — Outbound gRPC and adapters

Look up a project through `OutboundGrpcGateway`. `resolveCall` picks the
regional stub from `x-region`. Each region has its own bulkhead (`lanes.key`),
and `requireDeadline` refuses a binding that would leave without a deadline.

RabbitMQ and GraphQL stay optional adapters: this example binds an in-memory
AMQP port and declares an `@InboundGraphQL` mutation so the topology graph
shows both edges. Production swaps the memory channel for `amqplib` and mounts
`@nestjs/graphql`.

## What this example shows

- Per-message gRPC routing with `resolveCall`
- Keyed lanes so a slow region cannot take another region's concurrency
- Deadlines (`patience.eachTryMs`) and `outbound.grpc.requireDeadline`
- Rabbit inbound mapping + `bindRabbitOutbound`
- `@InboundGraphQL` declared on a controller, never in `forRoot`

ESTELA never imports `@grpc/grpc-js` or `amqplib`. The call function and the
AMQP port belong to the application.

## Run

```bash
npm install
npm run start -w @estela-examples/outbound-grpc
```

```bash
curl -s localhost:3005/projects/p-1 -H 'x-region: mx'
curl -s localhost:3005/integration/graph
```

## Test

```bash
npm test -w @estela-examples/outbound-grpc
```
