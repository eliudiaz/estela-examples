import { Module } from '@nestjs/common';
import { IntegrationModule } from '@estela/nest';
import { MEMORY_AMQP } from './adapters/amqp.types';
import { MemoryAmqpChannel } from './adapters/memory-amqp';
import { RabbitBridge } from './adapters/rabbit.bridge';
import { CatalogController } from './catalog/catalog.controller';
import { ProjectsGateway } from './catalog/projects.gateway';
import { RegionCatalog } from './catalog/region-clients';

export const memoryAmqp = new MemoryAmqpChannel();

@Module({
  imports: [
    IntegrationModule.forRoot({
      channels: [
        { name: 'catalog.events', type: 'direct' },
        { name: 'catalog.imported', type: 'direct' },
      ],
      rabbitChannel: memoryAmqp,
      rabbitMappings: [{ queue: 'catalog.in.q', channel: 'catalog.imported' }],
      outbound: {
        grpc: {
          requireDeadline: true,
        },
      },
    }),
  ],
  controllers: [CatalogController],
  providers: [
    RegionCatalog,
    ProjectsGateway,
    RabbitBridge,
    { provide: MEMORY_AMQP, useValue: memoryAmqp },
  ],
})
export class AppModule {}
