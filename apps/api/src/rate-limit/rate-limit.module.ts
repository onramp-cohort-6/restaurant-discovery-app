import { Inject, Module, type OnModuleDestroy } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import Redis from 'ioredis';
import {
  RATE_LIMIT_OPTIONS,
  RATE_LIMIT_REDIS,
  rateLimitOptionsFor,
} from './rate-limit.constants';
import { RateLimitGuard } from './rate-limit.guard';

@Module({
  providers: [
    {
      provide: RATE_LIMIT_OPTIONS,
      useFactory: () => rateLimitOptionsFor(process.env.NODE_ENV),
    },
    {
      provide: RATE_LIMIT_REDIS,
      useFactory: () => new Redis(process.env.REDIS_URL ?? ''),
    },
    { provide: APP_GUARD, useClass: RateLimitGuard },
  ],
})
export class RateLimitModule implements OnModuleDestroy {
  constructor(@Inject(RATE_LIMIT_REDIS) private readonly redis: Redis) {}

  async onModuleDestroy() {
    await this.redis.quit();
  }
}
