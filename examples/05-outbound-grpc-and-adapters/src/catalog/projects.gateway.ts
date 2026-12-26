import { Injectable, type OnModuleInit } from '@nestjs/common';
import { OutboundGrpcGateway, type OutboundGrpcCall } from '@estela/nest';
import { RegionCatalog, type GetProjectRequest, type Project } from './region-clients';

@Injectable()
export class ProjectsGateway implements OnModuleInit {
  constructor(
    private readonly grpcOut: OutboundGrpcGateway,
    private readonly catalog: RegionCatalog,
  ) {}

  onModuleInit(): void {
    this.grpcOut.bind<GetProjectRequest, Project>({
      name: 'projects.get',
      method: 'Projects/GetProject',
      resolveCall: (ctx) => this.callFor(String(ctx.message.headers['x-region'] ?? '')),
      care: {
        patience: { eachTryMs: 1_500 },
        tries: { max: 2, requireIdempotencyKey: true },
        lanes: {
          count: 2,
          key: (ctx) => String(ctx.message?.headers['x-region'] ?? 'unknown'),
          maxKeys: 16,
        },
      },
    });
  }

  get(id: string, region: string): Promise<Project> {
    return this.grpcOut.request<Project>('projects.get', {
      payload: { id },
      headers: {
        idempotencyKey: `project:${region}:${id}`,
        'x-region': region,
      },
    });
  }

  private callFor(region: string): OutboundGrpcCall<GetProjectRequest, Project> {
    const client = this.catalog.client(region);
    if (region !== 'mx' && region !== 'us') {
      throw new Error(`unknown region ${region}`);
    }
    return (request, init) => client.getProject(request, init);
  }
}
