import { Body, Controller, Get, Headers, Param, Post, Query } from '@nestjs/common';
import { ChannelRegistry, InboundGraphQL } from '@estela/nest';
import { ProjectsGateway } from './projects.gateway';
import type { Project } from './region-clients';

@Controller()
export class CatalogController {
  constructor(
    private readonly projects: ProjectsGateway,
    private readonly registry: ChannelRegistry,
  ) {}

  @Get('projects/:id')
  get(@Param('id') id: string, @Headers('x-region') region = 'mx'): Promise<Project> {
    return this.projects.get(id, region);
  }

  @Post('catalog/announce')
  async announce(@Body() body: { id: string }): Promise<{ accepted: true }> {
    await this.registry.send('catalog.events', body, { routingKey: 'project.updated' });
    return { accepted: true };
  }

  /**
   * GraphQL adapter pattern: the decorator declares the inbound channel.
   * A real GraphQL server would mount this resolver; the example keeps the
   * contract without pulling `@nestjs/graphql` into CI.
   */
  @InboundGraphQL({
    channel: 'catalog.imported',
    operation: 'mutation',
    requestReply: false,
  })
  importProject(@Body() body: { id: string }): { id: string } {
    return body;
  }

  @Get('catalog/imported')
  imported(@Query('limit') _limit?: string): { note: string } {
    return { note: 'See RabbitBridge.inbox and POST a message onto catalog.in.q' };
  }
}
