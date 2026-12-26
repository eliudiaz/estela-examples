import {
  MemoryIdempotencyStore,
  type IdempotencyRecord,
  type IdempotencyStore,
} from '@estela/nest';

/**
 * Application-owned store. Production would swap this for Redis; tests wrap it
 * with `captureTrail().store(...)` so ledger writes can be leak-checked.
 */
export class SwappableIdempotencyStore implements IdempotencyStore {
  private readonly inner = new MemoryIdempotencyStore({ purgeIntervalMs: false });
  readonly writes: Array<{ op: string; scope: string; key: string }> = [];

  begin(scope: string, key: string, ttlMs: number): Promise<boolean> {
    this.writes.push({ op: 'begin', scope, key });
    return this.inner.begin(scope, key, ttlMs);
  }

  complete(scope: string, key: string, result: Record<string, unknown>): Promise<void> {
    this.writes.push({ op: 'complete', scope, key });
    return this.inner.complete(scope, key, result);
  }

  fail(scope: string, key: string, error: unknown): Promise<void> {
    this.writes.push({ op: 'fail', scope, key });
    return this.inner.fail(scope, key, error);
  }

  get(scope: string, key: string): Promise<IdempotencyRecord | undefined> {
    return this.inner.get(scope, key);
  }

  release(scope: string, key: string): Promise<void> {
    this.writes.push({ op: 'release', scope, key });
    return this.inner.release(scope, key);
  }

  purgeExpired(): Promise<number> {
    return this.inner.purgeExpired();
  }

  close(): void {
    this.inner.close();
  }
}
