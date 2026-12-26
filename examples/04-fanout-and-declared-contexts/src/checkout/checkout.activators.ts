import { Injectable } from '@nestjs/common';
import { PubSub, ServiceActivator, type IntegrationMessage } from '@estela/nest';
import { currentRequestId, currentTenant } from '../context/stores';
import type { BranchResult, StartCheckoutDto } from './checkout.types';

@Injectable()
export class BranchLog {
  readonly results: BranchResult[] = [];
  readonly audits: BranchResult[] = [];
  readonly events: BranchResult[] = [];
  readonly queued: BranchResult[] = [];
  metricsWithoutTenant = 0;
  metricsCalls = 0;
  lastMetricsTenant: string | undefined;

  reset(): void {
    this.results.length = 0;
    this.audits.length = 0;
    this.events.length = 0;
    this.queued.length = 0;
    this.metricsWithoutTenant = 0;
    this.metricsCalls = 0;
    this.lastMetricsTenant = undefined;
  }
}

function snapshot(branch: string, detail: string): BranchResult {
  return {
    branch,
    tenant: currentTenant(),
    requestId: currentRequestId(),
    detail,
  };
}

@Injectable()
export class InventoryActivator {
  constructor(private readonly log: BranchLog) {}

  @ServiceActivator('inventory.reserve')
  reserve(payload: StartCheckoutDto): BranchResult {
    const result = snapshot('inventory', `reserved ${payload.qty} ${payload.sku}`);
    this.log.results.push(result);
    return result;
  }
}

@Injectable()
export class BillingActivator {
  constructor(private readonly log: BranchLog) {}

  @ServiceActivator('billing.authorize')
  authorize(payload: StartCheckoutDto): BranchResult {
    const result = snapshot('billing', `authorized ${payload.checkoutId}`);
    this.log.results.push(result);
    return result;
  }
}

@Injectable()
export class FraudActivator {
  constructor(private readonly log: BranchLog) {}

  @ServiceActivator('fraud.check')
  check(payload: StartCheckoutDto): BranchResult {
    const result = snapshot('fraud', `cleared ${payload.checkoutId}`);
    this.log.results.push(result);
    return result;
  }
}

@Injectable()
export class AuditActivator {
  constructor(private readonly log: BranchLog) {}

  @ServiceActivator('checkout.audit')
  record(payload: StartCheckoutDto): void {
    this.log.audits.push(snapshot('audit', payload.checkoutId));
  }
}

@Injectable()
export class TenantEventsActivator {
  constructor(private readonly log: BranchLog) {}

  @PubSub('tenant.events', { routingKey: 'checkout.*' })
  onStarted(payload: StartCheckoutDto, message: IntegrationMessage<StartCheckoutDto>): void {
    this.log.events.push(
      snapshot(
        'event',
        `${String(message.headers.routingKey ?? 'checkout.started')}:${payload.checkoutId}`,
      ),
    );
  }
}

@Injectable()
export class WorkQueueActivator {
  constructor(private readonly log: BranchLog) {}

  @ServiceActivator('checkout.work')
  work(payload: StartCheckoutDto): void {
    this.log.queued.push(snapshot('work', payload.checkoutId));
  }
}

@Injectable()
export class MetricsActivator {
  constructor(private readonly log: BranchLog) {}

  @ServiceActivator('metrics.sink')
  record(): void {
    this.log.metricsCalls += 1;
    this.log.lastMetricsTenant = currentTenant();
    if (currentTenant() === undefined) {
      this.log.metricsWithoutTenant += 1;
    }
  }
}
