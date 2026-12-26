import type { AmqpLikeChannel, AmqpMessage } from './amqp.types';

type Consumer = (msg: AmqpMessage | null) => void;

/**
 * In-memory AMQP port. Production injects an `amqplib` channel on `AMQP_CHANNEL`.
 * ESTELA never imports `amqplib`; the adapter only needs this shape.
 */
export class MemoryAmqpChannel implements AmqpLikeChannel {
  private readonly queues = new Map<string, AmqpMessage[]>();
  private readonly consumers = new Map<string, Consumer>();
  readonly published: Array<{ queue: string; body: unknown }> = [];

  async assertQueue(queue: string): Promise<{ queue: string }> {
    if (!this.queues.has(queue)) {
      this.queues.set(queue, []);
    }
    return { queue };
  }

  async consume(queue: string, handler: Consumer): Promise<{ consumerTag: string }> {
    this.consumers.set(queue, handler);
    for (const message of this.queues.get(queue) ?? []) {
      handler(message);
    }
    return { consumerTag: `mem-${queue}` };
  }

  ack(_msg: AmqpMessage): void {}

  nack(_msg: AmqpMessage, _all: boolean, _requeue: boolean): void {}

  sendToQueue(queue: string, content: Buffer): boolean {
    const message: AmqpMessage = { content, properties: { headers: {} } };
    const pending = this.queues.get(queue) ?? [];
    pending.push(message);
    this.queues.set(queue, pending);
    this.published.push({ queue, body: JSON.parse(content.toString('utf8')) as unknown });
    this.consumers.get(queue)?.(message);
    return true;
  }

  publish(exchange: string, routingKey: string, content: Buffer): boolean {
    return this.sendToQueue(`${exchange}:${routingKey}`, content);
  }

  async deliver(
    queue: string,
    payload: unknown,
    headers: Record<string, unknown> = {},
  ): Promise<void> {
    await this.assertQueue(queue);
    const message: AmqpMessage = {
      content: Buffer.from(JSON.stringify(payload), 'utf8'),
      properties: { headers },
    };
    const consumer = this.consumers.get(queue);
    if (consumer) {
      consumer(message);
      return;
    }
    const pending = this.queues.get(queue) ?? [];
    pending.push(message);
    this.queues.set(queue, pending);
  }
}
