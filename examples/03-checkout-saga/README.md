# 03 — Checkout saga

A checkout is a distributed saga: reserve stock in a unit of work, charge the
payment outside the transaction, then confirm. A declined charge compensates
the reservation. Concurrent checkouts take an exclusive lock on the checkout
id. A deadlock retries only the failed unit of work.

## Topology

```
POST /checkouts
  -> checkout.start (direct)
       filter valid command
       to checkout.run (direct)
         -> CheckoutActivator runs the saga
         -> publish checkout.events (pubsub, checkout.paid)
```

## What this example shows

- `saga()` units of work (`transaction`) and `outbound` steps
- Compensation of a committed reservation
- Exclusive locks (`MemoryLockPort` in process; Postgres advisory locks in production)
- `retry()` on `deadlock` / `lock-timeout` / `serialization`
- `unit.afterCommit()` notifications that run only after COMMIT
- `defineStateMachine` + `transition()` compare-and-set (`PENDING` → `RESERVED` → `PAID` | `CANCELLED`)
- A transactional in-memory ledger so idempotency and retry can run together

`MemoryIdempotencyLedger` is not transactional, so this example ships a ledger
that writes through the fake transaction handle.

## Run

```bash
npm install
npm run start -w @estela-examples/checkout-saga
```

```bash
curl -s localhost:3003/checkouts \
  -H 'content-type: application/json' \
  -H 'idempotency-key: chk-1' \
  -d '{"checkoutId":"chk-1","sku":"SKU-1","qty":1,"amountCents":3000}'
```

## Test

```bash
npm test -w @estela-examples/checkout-saga
```
