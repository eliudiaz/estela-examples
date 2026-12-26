# 01 — Order pipeline

A NestJS 11 service that places an order through ESTELA channels. The HTTP
adapter talks to a channel; the flow never imports a business class.

## What this example shows

- `direct`, `queue` and `pubsub` channels
- Fluent DSL: `filter` → `transform` → `wireTap` → `reply` → `route`, plus a
  second flow that ends with `to`
- `@InboundRest` request/reply and `@ServiceActivator` / `@PubSub`
- `x-trace-id` and `x-correlation-id` rebuilt on every hop

`route` and `to` terminate a pipeline. `reply()` therefore runs **before**
`route`, so the caller is answered and fulfillment continues on the routed
channel.

## Topology

```
POST /orders
  -> orders.place (direct)
       filter qty > 0
       transform price + region
       wireTap orders.audit (queue) -> AuditActivator
       reply to the HTTP caller
       route domestic | international (direct)
         -> publish domain.events (pubsub, order.placed)
         -> orders.archive (direct) -> to orders.ledger
```

## Run

From the repository root:

```bash
npm install
npm run start -w @estela-examples/order-pipeline
```

```bash
curl -s localhost:3001/orders \
  -H 'content-type: application/json' \
  -H 'x-trace-id: trace-demo' \
  -H 'x-correlation-id: corr-demo' \
  -d '{"sku":"SKU-1","qty":2,"unitPriceCents":1500,"country":"MX","customerId":"c-9"}'
```

## Test

```bash
npm test -w @estela-examples/order-pipeline
```

The suite boots the Nest module, posts through `@InboundRest`, and asserts
audit, pubsub and ledger hops keep the inbound trace and correlation ids.
Helpers come from `@estela/nest/testing` (`waitFor`, `collect`).
