import { Injectable } from '@nestjs/common';
import { ChannelRegistry, PubSub, ServiceActivator, type IntegrationMessage } from '@estela/nest';
import { CheckoutService } from './checkout.service';
import type { CheckoutReply, StartCheckoutDto } from './checkout.types';

@Injectable()
export class CheckoutLog {
  readonly events: Array<{ routingKey: string; reply: CheckoutReply; correlationId: string }> = [];

  reset(): void {
    this.events.length = 0;
  }
}

@Injectable()
export class CheckoutActivator {
  constructor(
    private readonly checkout: CheckoutService,
    private readonly registry: ChannelRegistry,
  ) {}

  @ServiceActivator('checkout.run')
  async run(
    payload: StartCheckoutDto,
    message: IntegrationMessage<StartCheckoutDto>,
  ): Promise<CheckoutReply> {
    const key = message.headers.idempotencyKey ?? payload.checkoutId;
    const reply = await this.checkout.start(payload, key);
    await this.registry.send('checkout.events', reply, {
      routingKey: `checkout.${reply.state.toLowerCase()}`,
      traceId: message.headers.traceId,
      correlationId: message.headers.correlationId,
      causationId: message.headers.id,
    });
    return reply;
  }
}

@Injectable()
export class CheckoutEventsActivator {
  constructor(private readonly log: CheckoutLog) {}

  @PubSub('checkout.events', { routingKey: 'checkout.*' })
  onEvent(payload: CheckoutReply, message: IntegrationMessage<CheckoutReply>): void {
    this.log.events.push({
      routingKey: String(message.headers.routingKey ?? 'checkout.paid'),
      reply: payload,
      correlationId: message.headers.correlationId,
    });
  }
}
