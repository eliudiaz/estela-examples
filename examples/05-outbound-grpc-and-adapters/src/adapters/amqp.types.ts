/**
 * Local copy of the AMQP port. `@estela/nest` 0.25.0 uses these shapes in
 * `forRoot({ rabbitChannel })` and `bindRabbitOutbound`, and does not re-export
 * the type names from the package barrel.
 */
export interface AmqpMessage {
  content: Buffer;
  fields?: Record<string, unknown>;
  properties?: {
    headers?: Record<string, unknown>;
    messageId?: string;
    [key: string]: unknown;
  };
}

export interface AmqpLikeChannel {
  assertQueue(queue: string, options?: unknown): Promise<unknown>;
  consume(
    queue: string,
    handler: (msg: AmqpMessage | null) => void,
  ): Promise<{ consumerTag?: string }>;
  ack(msg: AmqpMessage): void;
  nack(msg: AmqpMessage, all: boolean, requeue: boolean): void;
  sendToQueue(queue: string, content: Buffer, options?: unknown): boolean;
  publish?(exchange: string, routingKey: string, content: Buffer, options?: unknown): boolean;
}

export const MEMORY_AMQP = 'MEMORY_AMQP';
