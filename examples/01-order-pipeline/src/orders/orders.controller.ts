import { Body, Controller, Get, Post } from '@nestjs/common';
import { InboundRest } from '@estela/nest';
import { OrderStore } from './order.store';
import type { PlaceOrderDto } from './order.types';

@Controller()
export class OrdersController {
  constructor(private readonly store: OrderStore) {}

  @Post('orders')
  @InboundRest({ channel: 'orders.place', requestReply: true, timeoutMs: 5_000 })
  place(@Body() dto: PlaceOrderDto): PlaceOrderDto {
    return dto;
  }

  @Get('orders/audits')
  audits(): OrderStore['audits'] {
    return this.store.audits;
  }

  @Get('orders/events')
  events(): OrderStore['events'] {
    return this.store.events;
  }
}
