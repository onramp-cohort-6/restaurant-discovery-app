import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import {
  CLAIMS_JOBS,
  CLAIMS_QUEUE,
  type BackfillReviewsJobData,
} from './claims.constants';

@Processor(CLAIMS_QUEUE)
export class ClaimsProcessor extends WorkerHost {
  private readonly logger = new Logger(ClaimsProcessor.name);

  process(job: Job<BackfillReviewsJobData>): Promise<void> {
    if (job.name === CLAIMS_JOBS.BACKFILL_REVIEWS) {
      // Stub: the analyse-review job (M3) will read the restaurant's past
      // reviews from here
      this.logger.log(
        `Review backfill requested for restaurant ${job.data.restaurantId}`,
      );
    } else {
      this.logger.warn(`Unknown job type: ${job.name}`);
    }
    return Promise.resolve();
  }
}
