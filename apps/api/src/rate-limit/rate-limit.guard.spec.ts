import { HttpException, HttpStatus, Logger } from '@nestjs/common';
import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type Redis from 'ioredis';
import {
  rateLimitOptionsFor,
  type RateLimitOptions,
  type RateLimitPolicyName,
} from './rate-limit.constants';
import { RateLimitGuard } from './rate-limit.guard';

describe('RateLimitGuard', () => {
  const options: RateLimitOptions = { enabled: true, keyPrefix: 'rl:' };
  let reflector: { getAllAndOverride: jest.Mock };
  let transaction: {
    incr: jest.Mock;
    expire: jest.Mock;
    ttl: jest.Mock;
    exec: jest.Mock;
  };
  let redis: { multi: jest.Mock; status: string; disconnect: jest.Mock };
  let setHeader: jest.Mock;
  let warn: jest.SpyInstance;
  let guard: RateLimitGuard;

  const contextFor = (
    body: unknown = {},
    ip = '203.0.113.7',
    user?: { id: string },
  ) =>
    ({
      getHandler: () => undefined,
      getClass: () => undefined,
      switchToHttp: () => ({
        getRequest: () => ({ ip, body, user }),
        getResponse: () => ({ setHeader }),
      }),
    }) as unknown as ExecutionContext;

  /** Each exec() answers with the next count; the ttl is fixed */
  const countsAre = (...counts: number[]) => {
    for (const count of counts) {
      transaction.exec.mockResolvedValueOnce([
        [null, count],
        [null, 1],
        [null, 42],
      ]);
    }
  };

  const usePolicy = (policy: RateLimitPolicyName | undefined) =>
    reflector.getAllAndOverride.mockReturnValue(policy);

  beforeEach(() => {
    warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    options.enabled = true;
    reflector = { getAllAndOverride: jest.fn() };
    transaction = {
      incr: jest.fn().mockReturnThis(),
      expire: jest.fn().mockReturnThis(),
      ttl: jest.fn().mockReturnThis(),
      exec: jest.fn(),
    };
    redis = {
      multi: jest.fn(() => transaction),
      status: 'ready',
      disconnect: jest.fn(),
    };
    setHeader = jest.fn();
    guard = new RateLimitGuard(
      reflector as unknown as Reflector,
      options,
      redis as unknown as Redis,
    );
  });

  afterEach(() => jest.restoreAllMocks());

  it('lets a route without @RateLimit through without touching Redis', async () => {
    usePolicy(undefined);
    await expect(guard.canActivate(contextFor())).resolves.toBe(true);
    expect(redis.multi).not.toHaveBeenCalled();
  });

  it('lets everything through when limits are turned off', async () => {
    usePolicy('browse');
    options.enabled = false;
    await expect(guard.canActivate(contextFor())).resolves.toBe(true);
    expect(redis.multi).not.toHaveBeenCalled();
  });

  it('allows a request up to the limit, and sets the expiry only on a new count', async () => {
    usePolicy('browse');
    countsAre(120);

    await expect(guard.canActivate(contextFor())).resolves.toBe(true);
    const [key] = transaction.incr.mock.calls[0] as [string];
    expect(key).toMatch(/^rl:browse:ip:[0-9a-f]{32}$/);
    expect(key).not.toContain('203.0.113.7');
    expect(transaction.expire).toHaveBeenCalledWith(key, 60, 'NX');
  });

  it('refuses the request over the limit with 429 and Retry-After', async () => {
    usePolicy('browse');
    countsAre(121);

    const refusal = guard.canActivate(contextFor());
    await expect(refusal).rejects.toThrow(HttpException);
    await refusal.catch((error: HttpException) => {
      expect(error.getStatus()).toBe(HttpStatus.TOO_MANY_REQUESTS);
      expect(error.message).toBe('Too many requests. Try again in 42 seconds.');
    });
    expect(setHeader).toHaveBeenCalledWith('Retry-After', '42');
  });

  it('counts magic-link requests by IP and by email, ignoring case', async () => {
    usePolicy('magic-link');
    countsAre(1, 1, 1, 1);

    await guard.canActivate(contextFor({ email: 'Rita@Example.com ' }));
    await guard.canActivate(
      contextFor({ email: 'rita@example.com' }, '198.51.100.1'),
    );

    const keys = transaction.incr.mock.calls.map(([key]: [string]) => key);
    expect(keys[0]).toMatch(/^rl:magic-link:ip:/);
    expect(keys[1]).toMatch(/^rl:magic-link:email:/);
    // Same address from two IPs: one email count, two IP counts
    expect(keys[3]).toBe(keys[1]);
    expect(keys[2]).not.toBe(keys[0]);
    expect(transaction.expire).toHaveBeenCalledWith(keys[1], 900, 'NX');
  });

  it('refuses a fourth link for one address within 15 minutes', async () => {
    usePolicy('magic-link');
    countsAre(4, 4); // IP still under 30, email over 3

    await expect(
      guard.canActivate(contextFor({ email: 'rita@example.com' })),
    ).rejects.toMatchObject({ status: HttpStatus.TOO_MANY_REQUESTS });
  });

  it('stops at the IP refusal, so the address allowance is not spent', async () => {
    usePolicy('magic-link');
    countsAre(31);

    await expect(
      guard.canActivate(contextFor({ email: 'rita@example.com' })),
    ).rejects.toMatchObject({ status: HttpStatus.TOO_MANY_REQUESTS });
    expect(transaction.incr).toHaveBeenCalledTimes(1);
    expect(transaction.incr).toHaveBeenCalledWith(
      expect.stringMatching(/^rl:magic-link:ip:/),
    );
  });

  it('does not count text that is not a valid email address', async () => {
    usePolicy('magic-link');
    countsAre(1);

    await expect(
      guard.canActivate(contextFor({ email: 'not-an-email' })),
    ).resolves.toBe(true);
    expect(transaction.incr).toHaveBeenCalledTimes(1);
  });

  it('counts only by IP when the body has no email', async () => {
    usePolicy('magic-link');
    countsAre(1);

    await expect(guard.canActivate(contextFor({}))).resolves.toBe(true);
    expect(transaction.incr).toHaveBeenCalledTimes(1);
  });

  it('counts AI searches by user, not by IP', async () => {
    usePolicy('ai-search');
    countsAre(10, 10, 1, 1, 11); // Minute, then hour; the last stops early
    const search = (id: string, ip: string) =>
      guard.canActivate(contextFor({}, ip, { id }));

    await expect(search('rita', '203.0.113.7')).resolves.toBe(true);
    await expect(search('sami', '203.0.113.7')).resolves.toBe(true);
    await expect(search('rita', '198.51.100.1')).rejects.toMatchObject({
      status: HttpStatus.TOO_MANY_REQUESTS,
    });

    const keys = transaction.incr.mock.calls.map(([key]: [string]) => key);
    expect(keys).toHaveLength(5);
    expect(keys[0]).toMatch(/^rl:ai-search:minute:[0-9a-f]{32}$/);
    expect(keys[1]).toMatch(/^rl:ai-search:hour:[0-9a-f]{32}$/);
    expect(keys[2]).not.toBe(keys[0]);
    expect(keys[4]).toBe(keys[0]);
    expect(transaction.expire).toHaveBeenCalledWith(keys[0], 60, 'NX');
    expect(transaction.expire).toHaveBeenCalledWith(keys[1], 3600, 'NX');
  });

  it('refuses the 61st AI search in an hour', async () => {
    usePolicy('ai-search');
    countsAre(1, 60, 1, 61);
    const search = () =>
      guard.canActivate(contextFor({}, '203.0.113.7', { id: 'rita' }));

    await expect(search()).resolves.toBe(true);
    await expect(search()).rejects.toMatchObject({
      status: HttpStatus.TOO_MANY_REQUESTS,
    });
  });

  it('lets the request through when Redis fails, and logs it', async () => {
    usePolicy('browse');
    transaction.exec.mockRejectedValueOnce(new Error('connection lost'));

    await expect(guard.canActivate(contextFor())).resolves.toBe(true);
    expect(warn).toHaveBeenCalledWith(
      'Rate limit not checked: connection lost',
    );
  });

  it('skips Redis while it is not connected, without logging', async () => {
    usePolicy('browse');
    redis.status = 'reconnecting';

    await expect(guard.canActivate(contextFor())).resolves.toBe(true);
    expect(redis.multi).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
  });

  it('logs each message at most once a minute, even when errors alternate', async () => {
    usePolicy('browse');
    const now = jest.spyOn(Date, 'now').mockReturnValue(1_000_000);
    const failWith = async (message: string) => {
      transaction.exec.mockRejectedValueOnce(new Error(message));
      await guard.canActivate(contextFor());
    };

    await failWith('OOM');
    await failWith('READONLY');
    await failWith('OOM');
    await failWith('READONLY');
    expect(warn.mock.calls).toEqual([
      ['Rate limit not checked: OOM'],
      ['Rate limit not checked: READONLY'],
    ]);

    now.mockReturnValue(1_000_000 + 61_000);
    await failWith('OOM');
    expect(warn).toHaveBeenCalledTimes(3);
    now.mockRestore();
  });

  it('resets the connection after a timeout, logging it first', async () => {
    usePolicy('browse');
    transaction.exec.mockRejectedValueOnce(new Error('Command timed out'));

    await expect(guard.canActivate(contextFor())).resolves.toBe(true);
    expect(warn).toHaveBeenCalledWith(
      'Rate limit not checked: Command timed out',
    );
    expect(redis.disconnect).toHaveBeenCalledWith(true);
  });

  it('does not reset the connection for other errors', async () => {
    usePolicy('browse');
    transaction.exec.mockRejectedValueOnce(new Error('OOM'));

    await guard.canActivate(contextFor());
    expect(redis.disconnect).not.toHaveBeenCalled();
  });

  it('describes a long wait in minutes', async () => {
    usePolicy('magic-link');
    transaction.exec.mockResolvedValue([
      [null, 31],
      [null, 0],
      [null, 600],
    ]);

    await expect(
      guard.canActivate(contextFor({ email: 'rita@example.com' })),
    ).rejects.toThrow('Too many requests. Try again in 10 minutes.');
  });
});

describe('rateLimitOptionsFor', () => {
  it('turns limits off while tests run, so suites never get a 429', () => {
    expect(rateLimitOptionsFor('test').enabled).toBe(false);
  });

  it.each(['development', 'production', undefined])(
    'turns limits on for NODE_ENV=%s',
    (nodeEnv) => {
      expect(rateLimitOptionsFor(nodeEnv).enabled).toBe(true);
    },
  );
});
