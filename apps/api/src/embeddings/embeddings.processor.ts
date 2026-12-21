import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job, UnrecoverableError } from 'bullmq';
import { AiRequestRejectedException } from '../ai/ai-request-rejected.exception';
import {
  EMBEDDINGS_JOBS,
  EMBEDDINGS_QUEUE,
  type EmbedBranchJobData,
} from './embeddings.constants';
import { EmbeddingsService } from './embeddings.service';

@Processor(EMBEDDINGS_QUEUE)
export class EmbeddingsProcessor extends WorkerHost {
  private readonly logger = new Logger(EmbeddingsProcessor.name);

  constructor(private readonly embeddings: EmbeddingsService) {
    super();
  }

  async process(job: Job<EmbedBranchJobData>): Promise<void> {
    if (job.name !== EMBEDDINGS_JOBS.EMBED_BRANCH) {
      this.logger.warn(`Unknown job type: ${job.name}`);
      return;
    }
    try {
      await this.embeddings.embedBranch(job.data);
    } catch (error) {
      // OpenAI refused the request itself: trying again can't help
      if (error instanceof AiRequestRejectedException) {
        throw new UnrecoverableError(error.message);
      }
      throw error;
    }
  }

  // Failed jobs are removed from Redis, so this log is their only record
  @OnWorkerEvent('failed')
  onFailed(job: Job<EmbedBranchJobData> | undefined, error: Error): void {
    this.logger.error(
      `Job ${job?.name ?? 'unknown'} failed for branch ${job?.data.branchId ?? 'unknown'} (attempt ${job?.attemptsMade ?? 0} of ${job?.opts.attempts ?? 1}): ${error.message}`,
    );
  }
}
