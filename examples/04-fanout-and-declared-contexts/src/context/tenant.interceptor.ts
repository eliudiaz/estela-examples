import {
  Injectable,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor,
} from '@nestjs/common';
import type { Request } from 'express';
import { Observable } from 'rxjs';
import { requestStore, tenantStore } from './stores';

@Injectable()
export class TenantInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = context.switchToHttp().getRequest<Request>();
    const tenant = header(req, 'x-tenant-id') ?? 'public';
    const requestId = header(req, 'x-request-id') ?? `req-${Date.now()}`;

    return new Observable((subscriber) => {
      tenantStore.run({ 'x-tenant-id': tenant }, () => {
        requestStore.run({ 'x-request-id': requestId }, () => {
          next.handle().subscribe(subscriber);
        });
      });
    });
  }
}

function header(req: Request, name: string): string | undefined {
  const value = req.headers[name];
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}
