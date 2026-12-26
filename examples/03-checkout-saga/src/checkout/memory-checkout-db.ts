import {
  classifyPostgresError,
  type CasCommand,
  type CasResult,
  type IdempotencyLedger,
  type LedgerClaim,
  type TransactionPort,
  type TransitionPort,
} from '@estela/nest';
import type { CheckoutRow } from './checkout.types';

interface LedgerEntry {
  status: 'pending' | 'applied';
  response?: unknown;
}

export interface CheckoutTx {
  rows: Map<string, CheckoutRow>;
  ledger: Map<string, LedgerEntry>;
}

function cloneRows(rows: Map<string, CheckoutRow>): Map<string, CheckoutRow> {
  return new Map([...rows.entries()].map(([id, row]) => [id, { ...row }]));
}

function cloneLedger(ledger: Map<string, LedgerEntry>): Map<string, LedgerEntry> {
  return new Map([...ledger.entries()].map(([key, entry]) => [key, { ...entry }]));
}

/**
 * In-process stand-in for a SQL database. `run` snapshots rows and ledger
 * entries, commits them together, and rolls both back when a step throws.
 */
export class MemoryCheckoutDb {
  rows = new Map<string, CheckoutRow>();
  ledger = new Map<string, LedgerEntry>();
  failNextReserveWithDeadlock = false;
  readonly notifications: string[] = [];
  paymentAttempts = 0;

  readonly transactions: TransactionPort<CheckoutTx> = {
    run: async (work) => {
      const tx: CheckoutTx = {
        rows: cloneRows(this.rows),
        ledger: cloneLedger(this.ledger),
      };
      const result = await work(tx);
      this.rows = tx.rows;
      this.ledger = tx.ledger;
      return result;
    },
    classify: classifyPostgresError,
  };

  readonly transitions: TransitionPort<CheckoutTx> = {
    compareAndSet: async (tx, command: CasCommand): Promise<CasResult> => {
      const row = tx.rows.get(String(command.id));
      if (!row) {
        return { affected: 0 };
      }
      if (!command.from.includes(row.state)) {
        return { affected: 0 };
      }
      if (command.expectedVersion !== undefined && row.version !== command.expectedVersion) {
        return { affected: 0 };
      }
      row.state = command.to as CheckoutRow['state'];
      row.version += 1;
      return { affected: 1, version: row.version };
    },
  };

  readonly ledgerPort: IdempotencyLedger<CheckoutTx> = {
    transactional: true,
    claim: async (tx, scope, key): Promise<LedgerClaim> => {
      const storageKey = `${scope}::${key}`;
      const existing = tx.ledger.get(storageKey);
      if (existing?.status === 'applied') {
        return { status: 'replay', response: existing.response };
      }
      if (existing?.status === 'pending') {
        return { status: 'in-progress' };
      }
      tx.ledger.set(storageKey, { status: 'pending' });
      return { status: 'new' };
    },
    record: async (tx, scope, key, response) => {
      tx.ledger.set(`${scope}::${key}`, { status: 'applied', response });
    },
    release: async (tx, scope, key) => {
      tx.ledger.delete(`${scope}::${key}`);
    },
  };

  seed(row: CheckoutRow): void {
    this.rows.set(row.id, { ...row });
  }

  reset(): void {
    this.rows.clear();
    this.ledger.clear();
    this.failNextReserveWithDeadlock = false;
    this.notifications.length = 0;
    this.paymentAttempts = 0;
  }
}
