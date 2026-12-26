import { AsyncLocalStorage } from 'node:async_hooks';
import type { ContextSpec, ContextValues } from '@estela/nest';

export const tenantStore = new AsyncLocalStorage<ContextValues>();
export const requestStore = new AsyncLocalStorage<ContextValues>();

const over = (store: AsyncLocalStorage<ContextValues>) => ({
  capture: () => store.getStore(),
  restore: <T>(values: ContextValues, fn: () => T) => store.run({ ...values }, fn),
});

export const declaredContexts: ContextSpec[] = [
  {
    name: 'tenant',
    headers: ['x-tenant-id'],
    required: true,
    ...over(tenantStore),
  },
  {
    name: 'request',
    headers: ['x-request-id'],
    correlationId: (values) => values['x-request-id'],
    ...over(requestStore),
  },
];

export function currentTenant(): string | undefined {
  return tenantStore.getStore()?.['x-tenant-id'];
}

export function currentRequestId(): string | undefined {
  return requestStore.getStore()?.['x-request-id'];
}
