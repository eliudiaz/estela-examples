import { defineStateMachine, saga, transition, type SagaDefinition } from '@estela/nest';
import type { MemoryCheckoutDb, CheckoutTx } from './memory-checkout-db';
import type { CheckoutContext, CheckoutReply, CheckoutState } from './checkout.types';

export const CheckoutMachine = defineStateMachine('checkout', {
  PENDING: ['RESERVED', 'CANCELLED'],
  RESERVED: ['PAID', 'CANCELLED'],
  PAID: [],
  CANCELLED: [],
});

export function buildCheckoutSaga(
  db: MemoryCheckoutDb,
): SagaDefinition<CheckoutContext, CheckoutTx, CheckoutReply> {
  return saga<CheckoutContext, CheckoutTx, CheckoutReply>('checkout')
    .idempotent((ctx) => ctx.idempotencyKey)
    .lock('checkout', (ctx) => ctx.checkoutId, 'exclusive')
    .transaction('reserve', async (ctx, tx, unit) => {
      if (db.failNextReserveWithDeadlock) {
        db.failNextReserveWithDeadlock = false;
        throw Object.assign(new Error('deadlock detected'), { code: '40P01' });
      }
      if (!tx.rows.has(ctx.checkoutId)) {
        tx.rows.set(ctx.checkoutId, {
          id: ctx.checkoutId,
          sku: ctx.sku,
          qty: ctx.qty,
          amountCents: ctx.amountCents,
          state: 'PENDING',
          version: 0,
        });
      }
      await transition(CheckoutMachine, db.transitions, tx, {
        id: ctx.checkoutId,
        to: 'RESERVED',
      });
      const row = tx.rows.get(ctx.checkoutId);
      if (!row) {
        throw new Error(`checkout ${ctx.checkoutId} disappeared`);
      }
      ctx.reservationId = `rsv-${ctx.checkoutId}`;
      ctx.state = 'RESERVED';
      row.reservationId = ctx.reservationId;
      unit.afterCommit(() => {
        db.notifications.push(`reserved:${ctx.checkoutId}`);
      });
    })
    .outbound(
      'charge',
      async (ctx) => {
        db.paymentAttempts += 1;
        if (ctx.failPayment) {
          throw new Error('payment processor declined the charge');
        }
        ctx.paymentId = `pay-${ctx.checkoutId}`;
      },
      {
        compensate: async (ctx, tx) => {
          await transition(CheckoutMachine, db.transitions, tx, {
            id: ctx.checkoutId,
            to: 'CANCELLED',
          });
          const row = tx.rows.get(ctx.checkoutId);
          if (row) {
            delete row.reservationId;
          }
          ctx.reservationId = undefined;
          ctx.state = 'CANCELLED';
        },
      },
    )
    .transaction('confirm', async (ctx, tx, unit) => {
      await transition(CheckoutMachine, db.transitions, tx, {
        id: ctx.checkoutId,
        to: 'PAID',
      });
      const row = tx.rows.get(ctx.checkoutId);
      if (row && ctx.paymentId) {
        row.paymentId = ctx.paymentId;
      }
      ctx.state = 'PAID';
      unit.afterCommit(() => {
        db.notifications.push(`paid:${ctx.checkoutId}`);
      });
    })
    .retry({
      on: ['deadlock', 'lock-timeout', 'serialization'],
      attempts: 3,
      backoffMs: 5,
      jitter: 'none',
    })
    .reply((ctx) => ({
      checkoutId: ctx.checkoutId,
      state: ctx.state ?? currentState(db, ctx.checkoutId),
      reservationId: ctx.reservationId,
      paymentId: ctx.paymentId,
    }));
}

function currentState(db: MemoryCheckoutDb, checkoutId: string): CheckoutState {
  return db.rows.get(checkoutId)?.state ?? 'CANCELLED';
}
