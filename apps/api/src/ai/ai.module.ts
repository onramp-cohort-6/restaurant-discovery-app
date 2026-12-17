import { Module } from '@nestjs/common';
import OpenAI from 'openai';
import { AI_MAX_RETRIES, AI_TIMEOUT_MS, OPENAI_CLIENT } from './ai.constants';
import { AiService } from './ai.service';

@Module({
  providers: [
    {
      provide: OPENAI_CLIENT,
      useFactory: () => {
        const apiKey = process.env.OPENAI_API_KEY;
        // The SDK waits 10 minutes by default, far too long even for a job
        return apiKey
          ? new OpenAI({
              apiKey,
              timeout: AI_TIMEOUT_MS,
              maxRetries: AI_MAX_RETRIES,
            })
          : null;
      },
    },
    AiService,
  ],
  exports: [AiService],
})
export class AiModule {}
