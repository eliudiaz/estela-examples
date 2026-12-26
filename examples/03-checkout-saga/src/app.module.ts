import { Module } from '@nestjs/common';
import { IntegrationModule } from '@estela/nest';
import {
  CheckoutActivator,
  CheckoutEventsActivator,
  CheckoutLog,
} from './checkout/checkout.activator';
import { CheckoutController } from './checkout/checkout.controller';
import { StartCheckoutFlow } from './checkout/checkout.flow';
import { CheckoutDbHolder, CheckoutService } from './checkout/checkout.service';

@Module({
  imports: [
    IntegrationModule.forRoot(
      {
        channels: [
          { name: 'checkout.start', type: 'direct' },
          { name: 'checkout.run', type: 'direct' },
          { name: 'checkout.events', type: 'pubsub' },
        ],
        idempotency: { enabled: true },
      },
      [StartCheckoutFlow],
    ),
  ],
  controllers: [CheckoutController],
  providers: [
    CheckoutDbHolder,
    CheckoutService,
    CheckoutLog,
    CheckoutActivator,
    CheckoutEventsActivator,
  ],
})
export class AppModule {}
