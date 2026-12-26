# ESTELA examples

Runnable NestJS 11 applications that show how a service uses **ESTELA** (`@estela/nest`), the Enterprise Integration Patterns runtime of D&DD Technologies.

The flow talks to channels, not to classes. Each example is a complete Nest module with its own README, flow definitions, activators and tests against `@estela/nest/testing`.

## What is ESTELA?

**ESTELA** (`@estela/nest`) is an **Enterprise Integration Patterns (EIP) runtime for NestJS**, built by [D&DD Technologies](https://www.dyddtech.com). It brings proven Spring Integration semantics natively to Node.js and TypeScript so teams can build complex, observable message-driven backends without turning NestJS services into tangled chains of direct provider calls.

> **Why "Estela"?** *Estela* (Spanish for *"trail"*, the wake a comet leaves behind) reflects the runtime's core guarantee: every message that moves through your system leaves a complete trail — a `traceId`, `spanId`, correlation/causation headers, and a hop-by-hop history.

### The problem it solves

As NestJS backends grow, HTTP controllers, domain services, queues, retries, and third-party adapters quickly become tightly coupled. Changing a workflow means editing business classes, and tracing a request across async boundaries becomes guesswork.

ESTELA separates **integration orchestration** from **business logic**: **flows talk to named channels, not directly to classes.**

### Core capabilities

- **4 EIP channel types:** `direct`, `queue`, `pubsub`, and `fanout` in-memory channels, with external brokers plugged in cleanly as ports.
- **Fluent Flow DSL:** Compose pipelines with `filter → transform → wireTap → fanoutTo → jumpTo → publish → route → to → reply` and race-free request/reply timeouts.
- **Inbound & outbound adapters:** Declare REST, gRPC, RabbitMQ, and GraphQL entrypoints on NestJS controllers, plus per-message outbound gRPC routing with keyed bulkheads and deadlines.
- **Built-in resilience & compliance:** Scoped idempotency (`flow:*` / `activator:*`), distributed sagas with compensation and state transitions, automatic privacy redaction so PAN/PII never leaks to logs or ledgers, and declared `AsyncLocalStorage` contexts restored across async hops.
- **Live observability & deterministic testing:** Inspect live flow topology at `GET /integration/graph` (JSON & Mermaid) and test pipelines cleanly with `@estela/nest/testing` (`captureTrail`, `expectNoLeak`, `bindFlow`, `waitFor`).

Explore the runtime repository at [dyddtechnologies/estela-rt](https://github.com/dyddtechnologies/estela-rt) or learn more at [dyddtech.com](https://www.dyddtech.com).

![ESTELA EIP architecture](docs/diagrams/estela-eip-architecture.svg)

## License

The example code, tests, documentation and diagrams in this repository are MIT licensed. See [LICENSE](LICENSE).

`@estela/nest` itself is **commercial software of D&DD Technologies**. Use of ESTELA is subject to a commercial license and **requires a license key for production use**. Obtain a license from [D&DD Tech](https://www.dyddtech.com). The runtime is distributed from [dyddtechnologies/estela-rt](https://github.com/dyddtechnologies/estela-rt).

The 0.25.0 package used here does not enforce a license key at boot or in this test suite. That does not change the production license requirement.

## Runtime pin

These examples install the real release tarball, not a mock:

```bash
npm install https://github.com/dyddtechnologies/estela-rt/releases/download/v0.25.0/estela-nest-0.25.0.tgz
```

`v0.25.0` is the latest GitHub Release of `estela-rt` (published 2026-12-24). The public README of that repository still listed `v0.18.0` when these examples were written; the examples follow the live release and the types shipped in the 0.25.0 tarball (`@estela/nest` and `@estela/nest/testing`).

Requirements: Node.js 18+, NestJS 11, TypeScript strict mode.

## Examples

| Folder                                                                                 | What it demonstrates                                                                                                                                                                  |
| -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`examples/01-order-pipeline`](examples/01-order-pipeline)                             | `direct` + `queue` + `pubsub`, fluent DSL (`filter` → `transform` → `wireTap` → `reply` → `route`, plus `to`), `@InboundRest`, `@ServiceActivator`, `x-trace-id` / `x-correlation-id` |
| [`examples/02-idempotent-payments`](examples/02-idempotent-payments)                   | Idempotency on `flow:*` and `activator:*`, a swappable store, privacy redaction of PAN/PII, `expectNoLeak`                                                                            |
| [`examples/03-checkout-saga`](examples/03-checkout-saga)                               | Saga units of work, compensation, locks, retry, `afterCommit`, `transition()`                                                                                                         |
| [`examples/04-fanout-and-declared-contexts`](examples/04-fanout-and-declared-contexts) | `fanoutTo` / `jumpTo`, declared `AsyncLocalStorage` contexts, `GET /integration/graph` and `/integration/graph/mermaid`                                                               |
| [`examples/05-outbound-grpc-and-adapters`](examples/05-outbound-grpc-and-adapters)     | Outbound gRPC per-message routing, keyed bulkheads, deadlines, RabbitMQ and GraphQL adapter patterns                                                                                  |

`route` and `to` terminate a flow. Example 01 therefore answers the caller with `reply()` **before** `route`, which is the runtime invariant. The same example includes a second flow that ends with `to`.

## Architecture

A NestJS process boots `IntegrationModule.forRoot`. Inbound adapters sit on controllers and put a message on a channel. A flow or a `@ServiceActivator` is the single consumer of a `direct` channel. Side effects that must not close the HTTP reply use `wireTap`, `fanoutTo` or `publish`. Request/reply hops (`jumpTo`, inbound `requestReply`) own an ephemeral reply channel.

Privacy rules apply to the trail ESTELA writes: logs, idempotency records, saga ledgers, tap copies and error envelopes. Handlers still receive the live payload. Declared contexts capture application `AsyncLocalStorage` into headers at the edge and restore it behind `queue`, `pubsub` and `fanout`.

![Saga and tracing flow](docs/diagrams/saga-and-tracing-flow.svg)

## Quick start

```bash
npm install
npm run build
npm test
```

Run one service:

```bash
npm run start -w @estela-examples/order-pipeline
curl -s localhost:3001/orders \
  -H 'content-type: application/json' \
  -H 'x-trace-id: trace-demo' \
  -H 'x-correlation-id: corr-demo' \
  -d '{"sku":"SKU-1","qty":2,"unitPriceCents":1500,"country":"MX","customerId":"c-9"}'
```

Each workspace listens on its own port (`3001` … `3005`). Topology for a running example:

```bash
curl -s localhost:3004/integration/graph
curl -s localhost:3004/integration/graph/mermaid
```

## Verification

```bash
npm run lint
npm run format:check
npm run typecheck
npm run build
npm test
```

CI runs the same sequence on `ubuntu-24.04` with Node 22.

## Repository layout

```
examples/                 one NestJS application per folder
docs/diagrams/            architecture SVGs
.github/workflows/ci.yml  lint, format, typecheck, build, test
```

Workspace packages hoist NestJS, TypeScript and `@estela/nest` at the root so every example compiles against the same runtime pin.
