import { createHash } from 'node:crypto';
import {
  type CanActivate,
  type ExecutionContext,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request, Response } from 'express';
import type Redis from 'ioredis';
import {
  RATE_LIMIT_OPTIONS,
  RATE_LIMIT_POLICIES,
  RATE_LIMIT_REDIS,
  type RateLimitOptions,
  type RateLimitPolicyName,
  type RateLimitRule,
} from './rate-limit.constants';
import { RATE_LIMIT_KEY } from './rate-limit.decorator';
import { COMMAND_TIMED_OUT } from './rate-limit.redis';

const WARNING_INTERVAL_MS = 60_000;

/** Hashed, so IPs and email addresses never sit in Redis keys */
const hashOf = (value: string) =>
  createHash('sha256').update(value).digest('hex').slice(0, 32);

const describeWait = (seconds: number) =>
  seconds >= 60
    ? `${Math.ceil(seconds / 60)} minute${seconds > 60 ? 's' : ''}`
    : `${seconds} second${seconds === 1 ? '' : 's'}`;

/**
 * Global guard: counts requests to routes marked `@RateLimit()` in Redis, so
 * every API instance shares the same counts. Answers 429 with Retry-After.
 */
@Injectable()
export class RateLimitGuard implements CanActivate {
  private readonly logger = new Logger(RateLimitGuard.name);
  /** When each message was last logged; entries go after a minute */
  private readonly lastLogged = new Map<string, number>();

  constructor(
    private readonly reflector: Reflector,
    @Inject(RATE_LIMIT_OPTIONS) private readonly options: RateLimitOptions,
    @Inject(RATE_LIMIT_REDIS) private readonly redis: Redis,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const policy = this.reflector.getAllAndOverride<
      RateLimitPolicyName | undefined
    >(RATE_LIMIT_KEY, [context.getHandler(), context.getClass()]);
    if (!policy || !this.options.enabled) return true;

    const http = context.switchToHttp();
    const request = http.getRequest<Request>();

    for (const rule of RATE_LIMIT_POLICIES[policy]) {
      const tracker = rule.trackBy(request);
      if (!tracker) continue;
      const key = `${this.options.keyPrefix}${policy}:${rule.name}:${hashOf(tracker)}`;
      const retryAfter = await this.hit(key, rule);
      // Stop at the first refusal, so later rules aren't counted
      if (retryAfter > 0) this.refuse(http.getResponse<Response>(), retryAfter);
    }
    return true;
  }

  private refuse(response: Response, retryAfter: number): never {
    response.setHeader('Retry-After', String(retryAfter));
    throw new HttpException(
      `Too many requests. Try again in ${describeWait(retryAfter)}.`,
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }

  /** Counts one request: 0 if allowed, else seconds until the count resets */
  private async hit(key: string, rule: RateLimitRule): Promise<number> {
    // Not connected: let the request through without trying; the connection
    // logger has already reported the outage
    if (this.redis.status !== 'ready') return 0;
    try {
      // One round trip, all or nothing: the count can never lose its expiry
      const results = await this.redis
        .multi()
        .incr(key)
        .expire(key, rule.windowSeconds, 'NX')
        .ttl(key)
        .exec();
      if (!results) throw new Error('Redis transaction aborted');
      const failed = results.find(([error]) => error);
      if (failed?.[0]) throw failed[0];

      const [[, count], , [, ttl]] = results as [
        [null, number],
        [null, number],
        [null, number],
      ];
      if (count <= rule.limit) return 0;
      return ttl > 0 ? ttl : rule.windowSeconds;
    } catch (error) {
      // Fail open: a Redis outage shouldn't take sign-in or browsing down
      this.warn(error);
      this.resetIfStalled(error);
      return 0;
    }
  }

  /**
   * A timed-out command stays in ioredis's queue until Redis replies, so a
   * Redis that stays connected but silent would collect one per request.
   * Reconnecting drops them (nothing is resent), and until the connection is
   * ready again the guard doesn't call Redis at all. Only a timeout does this,
   * so a healthy connection is never reset.
   */
  private resetIfStalled(error: unknown) {
    const timedOut =
      error instanceof Error && error.message === COMMAND_TIMED_OUT;
    if (timedOut && this.redis.status === 'ready') this.redis.disconnect(true);
  }

  /**
   * Logs a failed check, such as a timeout on a connection that stopped
   * replying. A lost connection is left to the connection logger, which
   * reports it once, and a repeated message is logged at most once a minute.
   */
  private warn(error: unknown) {
    if (this.redis.status !== 'ready') return;
    const message = error instanceof Error ? error.message : String(error);
    const now = Date.now();
    for (const [logged, at] of this.lastLogged) {
      if (now - at >= WARNING_INTERVAL_MS) this.lastLogged.delete(logged);
    }
    if (this.lastLogged.has(message)) return;
    this.lastLogged.set(message, now);
    this.logger.warn(`Rate limit not checked: ${message}`);
  }
}
