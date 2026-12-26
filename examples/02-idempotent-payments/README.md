# 02 — Idempotent payments

Capture a card payment once, even when the client retries. PAN, CVV and payer
PII stay on the live message and never land in logs, the idempotency store or
the audit trail.

## What this example shows

- Idempotency scopes `flow:capture-payment` and `activator:ChargeActivator.charge`
- A swappable `IdempotencyStore` (`SwappableIdempotencyStore`) in place of the
  default memory store
- Privacy profile `card` with `Show.Ends` / `Show.Omitted` / `Show.Hidden`
- `Remember.Sealed` so a request/reply replay can return the original answer
  without writing the raw payload
- `expectNoLeak` from `@estela/nest/testing`

Once explicit privacy reaches a `wireTap`, the tap copy is shown as redacted
(`TapCopy.AsShown`). The charge activator and the HTTP reply still receive the
live PAN. The audit activator sees only the last four digits.

A key is never generated. The client sends `Idempotency-Key`. The inbound
adapter claims `inbound:payments.capture`; the flow and the activator reuse the
same key on `flow:*` and `activator:*`.

## Run

```bash
npm install
npm run start -w @estela-examples/idempotent-payments
```

```bash
curl -s localhost:3002/payments \
  -H 'content-type: application/json' \
  -H 'idempotency-key: pay-1001' \
  -d '{"paymentId":"p-1001","amountCents":2599,"currency":"MXN","pan":"4111111111111111","cvv":"123","email":"buyer@example.test","cardholder":"Ada Lovelace"}'
```

Repeat the same call: the charge activator does not run again.

## Test

```bash
npm test -w @estela-examples/idempotent-payments
```
