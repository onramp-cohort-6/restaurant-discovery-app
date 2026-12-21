import { Logger } from '@nestjs/common';
import Redis from 'ioredis';

/**
 * The guard lets requests through when Redis fails, so failing must be quick.
 * With ioredis's defaults a command waits through about 20 reconnects (around
 * 10 s) while Redis is down, and has no deadline at all on a connection that
 * stays open but stops replying; every sign-in and browse request would wait
 * with it.
 */
export const RATE_LIMIT_REDIS_OPTIONS = {
  enableOfflineQueue: false,
  maxRetriesPerRequest: 1,
  // Also bounds quit() on shutdown, which then falls back to disconnect()
  commandTimeout: 500,
  // After a reconnect, drop commands that never got a reply instead of
  // sending them again: a resent INCR would count a request twice
  autoResendUnfulfilledCommands: false,
} as const;

/** What ioredis rejects a command with when `commandTimeout` runs out */
export const COMMAND_TIMED_OUT = 'Command timed out';

export function createRateLimitRedis(url: string): Redis {
  const logger = new Logger('RateLimitRedis');
  const redis = new Redis(url, RATE_LIMIT_REDIS_OPTIONS);

  // Without a listener ioredis prints every reconnect error with
  // console.error. Log once per outage, and again when Redis is back.
  let down = false;
  redis.on('error', (error: Error) => {
    if (down) return;
    down = true;
    logger.warn(
      `Redis unreachable, rate limits are off until it's back: ${error.message}`,
    );
  });
  redis.on('ready', () => {
    if (!down) return;
    down = false;
    logger.log('Redis is back, rate limits are on again');
  });
  return redis;
}
