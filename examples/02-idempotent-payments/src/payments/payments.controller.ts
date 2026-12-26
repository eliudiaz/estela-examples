import { Body, Controller, Headers, Post } from '@nestjs/common';
import { InboundRest, Remember } from '@estela/nest';
import type { CapturePaymentDto } from './payment.types';

@Controller()
export class PaymentsController {
  @Post('payments')
  @InboundRest({
    channel: 'payments.capture',
    requestReply: true,
    timeoutMs: 5_000,
    privacy: 'card',
    idempotency: {
      onDuplicate: 'replay',
      remember: Remember.Sealed,
    },
  })
  capture(
    @Body() dto: CapturePaymentDto,
    @Headers('idempotency-key') _idempotencyKey?: string,
  ): CapturePaymentDto {
    return dto;
  }
}
