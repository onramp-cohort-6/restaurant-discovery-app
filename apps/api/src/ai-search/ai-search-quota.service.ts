import {
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import type Redis from 'ioredis';
import { RATE_LIMIT_REDIS } from '../rate-limit';
import { AI_SEARCH_DAILY_LIMIT } from './ai-search.constants';

const TWO_DAYS_SECONDS = 2 * 24 * 60 * 60;

const beirutDate = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Beirut',
  dateStyle: 'short',
});

const quotaKey = (userId: string, now: Date) =>
  `ai-search:${beirutDate.format(now)}:${userId}`;

const UNAVAILABLE =
  'AI search is temporarily unavailable. Try again in a moment.';

export interface QuotaUse {
  key: string;
  remaining: number;
}

/**
 * Counts each diner's AI searches per day in Beirut. Every search costs money,
 * so unlike the rate limits this refuses when Redis can't count.
 */
@Injectable()
export class AiSearchQuotaService {
  private readonly logger = new Logger(AiSearchQuotaService.name);

  constructor(@Inject(RATE_LIMIT_REDIS) private readonly redis: Redis) {}

  async use(userId: string, now: Date = new Date()): Promise<QuotaUse> {
    const key = quotaKey(userId, now);
    const count = await this.increment(key);
    if (count > AI_SEARCH_DAILY_LIMIT) {
      await this.giveBack(key);
      throw new HttpException(
        `You've used today's ${AI_SEARCH_DAILY_LIMIT} AI searches. You can still browse with the filters.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    return { key, remaining: AI_SEARCH_DAILY_LIMIT - count };
  }

  /** Searches left today, without using one */
  async remaining(userId: string, now: Date = new Date()): Promise<number> {
    try {
      const used = Number((await this.redis.get(quotaKey(userId, now))) ?? 0);
      return Math.max(0, AI_SEARCH_DAILY_LIMIT - used);
    } catch (error) {
      this.logger.error(`AI search quota not read: ${String(error)}`);
      throw new ServiceUnavailableException(UNAVAILABLE);
    }
  }

  /** For a search that failed: the diner got nothing for it */
  async giveBack(key: string): Promise<void> {
    try {
      await this.redis.decr(key);
    } catch (error) {
      this.logger.warn(`AI search not given back: ${String(error)}`);
    }
  }

  private async increment(key: string): Promise<number> {
    try {
      const results = await this.redis
        .multi()
        .incr(key)
        .expire(key, TWO_DAYS_SECONDS, 'NX')
        .exec();
      const [error, count] = results?.[0] ?? [new Error('No reply')];
      if (error) throw error;
      return count as number;
    } catch (error) {
      this.logger.error(`AI search quota not checked: ${String(error)}`);
      throw new ServiceUnavailableException(UNAVAILABLE);
    }
  }
}
