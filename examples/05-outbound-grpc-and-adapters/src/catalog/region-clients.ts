import { Injectable } from '@nestjs/common';
import type { OutboundGrpcCallInit } from '@estela/nest';

export interface GetProjectRequest {
  id: string;
}

export interface Project {
  id: string;
  region: string;
  name: string;
}

export interface RegionClient {
  getProject(request: GetProjectRequest, init: OutboundGrpcCallInit): Promise<Project>;
}

@Injectable()
export class RegionCatalog {
  readonly calls: Array<{ region: string; id: string; timeoutMs: number; deadline?: Date }> = [];
  delayMs = 0;
  inFlight = 0;
  maxInFlight = 0;

  client(region: string): RegionClient {
    return {
      getProject: async (request, init) => {
        this.calls.push({
          region,
          id: request.id,
          timeoutMs: init.timeoutMs,
          deadline: init.deadline,
        });
        this.inFlight += 1;
        this.maxInFlight = Math.max(this.maxInFlight, this.inFlight);
        try {
          if (this.delayMs > 0) {
            await abortableDelay(this.delayMs, init.signal);
          }
          return { id: request.id, region, name: `${region}-project-${request.id}` };
        } finally {
          this.inFlight -= 1;
        }
      },
    };
  }

  reset(): void {
    this.calls.length = 0;
    this.delayMs = 0;
    this.inFlight = 0;
    this.maxInFlight = 0;
  }
}

function abortableDelay(ms: number, signal: AbortSignal | undefined): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener(
      'abort',
      () => {
        clearTimeout(timer);
        reject(Object.assign(new Error('aborted'), { code: 1 }));
      },
      { once: true },
    );
  });
}
