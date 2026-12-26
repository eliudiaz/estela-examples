import { Body, Controller, Post } from '@nestjs/common';
import { ChannelRegistry, InboundRest } from '@estela/nest';
import type { StartCheckoutDto } from './checkout.types';

@Controller()
export class CheckoutController {
  constructor(private readonly registry: ChannelRegistry) {}

  @Post('checkouts')
  @InboundRest({
    channel: 'checkout.start',
    requestReply: true,
    timeoutMs: 5_000,
  })
  start(@Body() dto: StartCheckoutDto): StartCheckoutDto {
    return dto;
  }

  @Post('checkouts/work')
  async enqueue(@Body() dto: StartCheckoutDto): Promise<{ accepted: true }> {
    await this.registry.send('checkout.work', dto);
    return { accepted: true };
  }
}
