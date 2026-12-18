import { forwardRef, Global, Module } from '@nestjs/common'
import { ConfigModule } from '@nestjs/config'
import { ApplicationModule } from '../../../application/application.module'
import { GtOutboundProcessorService } from './gt-outbound-processor.service'
import { GtInboundProcessorService } from './gt-inbound-processor.service'
import { GtWebhookQueueService } from './gt-webhook-queue.service'
import { GtWebhookWorkersService } from './gt-webhook-workers.service'

@Global()
@Module({
  imports: [ConfigModule, forwardRef(() => ApplicationModule)],
  providers: [
    GtOutboundProcessorService,
    GtInboundProcessorService,
    GtWebhookQueueService,
    GtWebhookWorkersService,
  ],
  exports: [
    GtOutboundProcessorService,
    GtInboundProcessorService,
    GtWebhookQueueService,
  ],
})
export class GtWebhooksQueueModule {}
