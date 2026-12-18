import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { StorageModule } from '../storage/storage.module';
import { AdminClaimsController } from './admin-claims.controller';
import { AdminClaimsService } from './admin-claims.service';
import { CLAIMS_QUEUE } from './claims.constants';
import { ClaimsController } from './claims.controller';
import { ClaimsProcessor } from './claims.processor';
import { ClaimsService } from './claims.service';

@Module({
  imports: [
    StorageModule,
    BullModule.registerQueue({
      name: CLAIMS_QUEUE,
      defaultJobOptions: {
        attempts: 3,
        backoff: { type: 'exponential', delay: 1000 },
        removeOnComplete: true,
        // The job ID is per restaurant, and a kept job would make BullMQ ignore
        // the next one with that ID. ClaimsProcessor.onFailed logs failures.
        removeOnFail: true,
      },
    }),
  ],
  controllers: [ClaimsController, AdminClaimsController],
  providers: [ClaimsService, AdminClaimsService, ClaimsProcessor],
})
export class ClaimsModule {}
