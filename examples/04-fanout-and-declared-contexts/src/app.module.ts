import { Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { IntegrationModule } from '@estela/nest';
import { StartCheckoutFlow } from './checkout/checkout.flow';
import {
  AuditActivator,
  BillingActivator,
  BranchLog,
  FraudActivator,
  InventoryActivator,
  MetricsActivator,
  TenantEventsActivator,
  WorkQueueActivator,
} from './checkout/checkout.activators';
import { CheckoutController } from './checkout/checkout.controller';
import { declaredContexts } from './context/stores';
import { TenantInterceptor } from './context/tenant.interceptor';

@Module({
  imports: [
    IntegrationModule.forRoot(
      {
        context: declaredContexts,
        channels: [
          { name: 'checkout.start', type: 'direct' },
          { name: 'inventory.reserve', type: 'direct' },
          { name: 'billing.authorize', type: 'direct' },
          { name: 'fraud.check', type: 'direct' },
          { name: 'checkout.audit', type: 'queue', capacity: 1_000, context: 'all' },
          { name: 'checkout.work', type: 'queue', capacity: 1_000, context: 'all' },
          { name: 'tenant.events', type: 'pubsub', context: ['tenant', 'request'] },
          { name: 'metrics.sink', type: 'queue', capacity: 1_000, context: 'none' },
          {
            name: 'ops.broadcast',
            type: 'fanout',
            context: 'all',
            bindings: ['checkout.audit'],
          },
        ],
      },
      [StartCheckoutFlow],
    ),
  ],
  controllers: [CheckoutController],
  providers: [
    BranchLog,
    InventoryActivator,
    BillingActivator,
    FraudActivator,
    AuditActivator,
    TenantEventsActivator,
    WorkQueueActivator,
    MetricsActivator,
    { provide: APP_INTERCEPTOR, useClass: TenantInterceptor },
  ],
})
export class AppModule {}
