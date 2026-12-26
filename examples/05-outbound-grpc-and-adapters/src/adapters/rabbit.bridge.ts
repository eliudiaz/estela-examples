import { Inject, Injectable, type OnModuleInit } from '@nestjs/common';
import { ChannelRegistry, ServiceActivator, bindRabbitOutbound } from '@estela/nest';
import { MEMORY_AMQP, type AmqpLikeChannel } from './amqp.types';

@Injectable()
export class RabbitBridge implements OnModuleInit {
  readonly inbox: unknown[] = [];

  constructor(
    @Inject(MEMORY_AMQP) private readonly amqp: AmqpLikeChannel,
    private readonly registry: ChannelRegistry,
  ) {}

  onModuleInit(): void {
    bindRabbitOutbound(this.amqp, this.registry, 'catalog.events', {
      queue: 'catalog.events.q',
    });
  }

  @ServiceActivator('catalog.imported')
  imported(payload: unknown): void {
    this.inbox.push(payload);
  }
}
