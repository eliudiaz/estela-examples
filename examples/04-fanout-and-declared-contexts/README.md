# 04 — Fan-out and declared contexts

Checkout starts three branches: inventory and billing run in parallel
(`fanoutTo`), fraud is a request/reply jump (`jumpTo`). Tenant and request
identifiers live in the application's own `AsyncLocalStorage` and are declared
as ESTELA contexts, so a handler behind a queue still sees them.

## What this example shows

- `fanoutTo` parallel branches and `jumpTo` request/reply
- Declared contexts (`x-tenant-id` required, `x-request-id` as correlation)
- Per-channel restore: `all`, a name list, or `none` on the metrics sink
- Live topology: `GET /integration/graph` and `GET /integration/graph/mermaid`

A `direct` channel restores every declared context. Every `queue`, `pubsub`
and `fanout` channel names its restore policy. Context headers are reserved:
handlers read `tenantStore` / `requestStore`, they do not copy the values into
the payload.

## Run

```bash
npm install
npm run start -w @estela-examples/fanout-contexts
```

```bash
curl -s localhost:3004/checkouts \
  -H 'content-type: application/json' \
  -H 'x-tenant-id: acme' \
  -H 'x-request-id: req-77' \
  -d '{"checkoutId":"chk-77","sku":"SKU-1","qty":1}'

curl -s localhost:3004/integration/graph
curl -s localhost:3004/integration/graph/mermaid
```

## Test

```bash
npm test -w @estela-examples/fanout-contexts
```
