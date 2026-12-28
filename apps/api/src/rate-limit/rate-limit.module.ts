import { Inject, Module, type OnModuleDestroy } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import type Redis from 'ioredis';
import {
  RATE_LIMIT_OPTIONS,
  RATE_LIMIT_REDIS,
  rateLimitOptionsFor,
} from './rate-limit.constants';
import { RateLimitGuard } from './rate-limit.guard';
import { createRateLimitRedis } from './rate-limit.redis';

@Module({
  providers: [
    {
      provide: RATE_LIMIT_OPTIONS,
      useFactory: () => rateLimitOptionsFor(process.env.NODE_ENV),
    },
    {
      provide: RATE_LIMIT_REDIS,
      useFactory: () => createRateLimitRedis(process.env.REDIS_URL ?? ''),
    },
    { provide: APP_GUARD, useClass: RateLimitGuard },
  ],
  exports: [RATE_LIMIT_REDIS],
})
export class RateLimitModule implements OnModuleDestroy {
  constructor(@Inject(RATE_LIMIT_REDIS) private readonly redis: Redis) {}

  async onModuleDestroy() {
    // quit() fails at once while Redis is down; just drop the connection then
    await this.redis.quit().catch(() => this.redis.disconnect());
  }
}
