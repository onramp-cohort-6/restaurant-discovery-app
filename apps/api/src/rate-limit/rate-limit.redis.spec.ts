import { type ExecutionContext, Logger } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type Redis from 'ioredis';
import { RateLimitGuard } from './rate-limit.guard';
import { createRateLimitRedis } from './rate-limit.redis';

// Nothing listens on port 1: the same as Redis being stopped
const DOWN_URL = 'redis://127.0.0.1:1';

describe('createRateLimitRedis', () => {
  let redis: Redis;
  let warn: jest.SpyInstance;
  let log: jest.SpyInstance;

  beforeEach(() => {
    warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    log = jest.spyOn(Logger.prototype, 'log').mockImplementation();
    redis = createRateLimitRedis(DOWN_URL);
  });

  afterEach(() => {
    redis.disconnect();
    jest.restoreAllMocks();
  });

  it('lets a rate-limited request through at once while Redis is down', async () => {
    const guard = new RateLimitGuard(
      { getAllAndOverride: () => 'browse' } as unknown as Reflector,
      { enabled: true, keyPrefix: 'rl:' },
      redis,
    );
    const context = {
      getHandler: () => undefined,
      getClass: () => undefined,
      switchToHttp: () => ({
        getRequest: () => ({ ip: '203.0.113.7', body: {} }),
        getResponse: () => ({ setHeader: jest.fn() }),
      }),
    } as unknown as ExecutionContext;

    const started = Date.now();
    await expect(guard.canActivate(context)).resolves.toBe(true);
    // ioredis's defaults would wait through ~20 reconnects (around 10 s)
    expect(Date.now() - started).toBeLessThan(500);
  });

  it('logs through Logger once per outage, and again when Redis is back', () => {
    redis.disconnect(); // stop real reconnects; drive the events by hand

    redis.emit('error', new Error('connect ECONNREFUSED'));
    redis.emit('error', new Error('connect ECONNREFUSED'));
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith(
      "Redis unreachable, rate limits are off until it's back: connect ECONNREFUSED",
    );

    redis.emit('ready');
    expect(log).toHaveBeenCalledWith('Redis is back, rate limits are on again');

    redis.emit('error', new Error('connection lost'));
    expect(warn).toHaveBeenCalledTimes(2);
  });

  it('does not log when Redis connects normally', () => {
    redis.disconnect();
    redis.emit('ready');
    expect(log).not.toHaveBeenCalled();
  });
});
