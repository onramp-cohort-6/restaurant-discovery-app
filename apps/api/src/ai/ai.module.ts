import { Module } from '@nestjs/common';
import OpenAI from 'openai';
import { OPENAI_CLIENT } from './ai.constants';
import { AiService } from './ai.service';

@Module({
  providers: [
    {
      provide: OPENAI_CLIENT,
      useFactory: () => {
        const apiKey = process.env.OPENAI_API_KEY;
        // The SDK waits 10 minutes by default, far too long for someone
        // waiting on a search. It retries a failed request twice.
        return apiKey ? new OpenAI({ apiKey, timeout: 15_000 }) : null;
      },
    },
    AiService,
  ],
  exports: [AiService],
})
export class AiModule {}
