import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { AiModule } from '../ai/ai.module';
import { EMBEDDINGS_QUEUE } from './embeddings.constants';
import { EmbeddingsController } from './embeddings.controller';
import { EmbeddingsProcessor } from './embeddings.processor';
import { EmbeddingsService } from './embeddings.service';
import { VectorSearchService } from './vector-search.service';

@Module({
  imports: [
    AiModule,
    BullModule.registerQueue({
      name: EMBEDDINGS_QUEUE,
      defaultJobOptions: {
        attempts: 3,
        backoff: { type: 'exponential', delay: 5_000 },
        removeOnComplete: true,
        removeOnFail: true,
      },
    }),
  ],
  controllers: [EmbeddingsController],
  providers: [EmbeddingsService, EmbeddingsProcessor, VectorSearchService],
  exports: [EmbeddingsService, VectorSearchService],
})
export class EmbeddingsModule {}
