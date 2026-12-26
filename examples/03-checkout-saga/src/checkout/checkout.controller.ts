import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { InboundRest } from '@estela/nest';
import { CheckoutService } from './checkout.service';
import type { StartCheckoutDto } from './checkout.types';

@Controller()
export class CheckoutController {
  constructor(private readonly checkout: CheckoutService) {}

  @Post('checkouts')
  @InboundRest({ channel: 'checkout.start', requestReply: true, timeoutMs: 5_000 })
  start(@Body() dto: StartCheckoutDto): StartCheckoutDto {
    return dto;
  }

  @Get('checkouts/:id')
  read(@Param('id') id: string): unknown {
    return this.checkout.db.rows.get(id) ?? { status: 'missing' };
  }
}
