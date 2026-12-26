import { Injectable } from '@nestjs/common';
import { HopLogger, SagaRunner } from '@estela/nest';
import { MemoryLockPort } from '@estela/nest/testing';
import { buildCheckoutSaga } from './checkout.saga';
import type { CheckoutTx, MemoryCheckoutDb } from './memory-checkout-db';
import { MemoryCheckoutDb as CheckoutDb } from './memory-checkout-db';
import type { CheckoutReply, StartCheckoutDto } from './checkout.types';

@Injectable()
export class CheckoutDbHolder {
  readonly db = new CheckoutDb();
}

@Injectable()
export class CheckoutService {
  private readonly runner: SagaRunner<CheckoutTx>;
  readonly locks = new MemoryLockPort<CheckoutTx>();

  constructor(private readonly holder: CheckoutDbHolder) {
    this.runner = new SagaRunner<CheckoutTx>({
      transactions: holder.db.transactions,
      ledger: holder.db.ledgerPort,
      locks: this.locks,
      logger: new HopLogger(),
      sleep: async () => undefined,
      random: () => 0,
    });
  }

  get db(): MemoryCheckoutDb {
    return this.holder.db;
  }

  async start(dto: StartCheckoutDto, idempotencyKey: string): Promise<CheckoutReply> {
    return this.runner.run(buildCheckoutSaga(this.holder.db), {
      checkoutId: dto.checkoutId,
      sku: dto.sku,
      qty: dto.qty,
      amountCents: dto.amountCents,
      idempotencyKey,
      failPayment: dto.failPayment,
    });
  }
}
