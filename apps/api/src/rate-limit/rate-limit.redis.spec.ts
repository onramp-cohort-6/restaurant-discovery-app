import { createServer, type Server, type Socket } from 'node:net';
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

/**
 * A server that answers ioredis's handshake and then never replies:
 * Redis still connected, but hung
 */
interface HungRedis {
  url: string;
  /** Every command name received, across reconnects */
  commands: string[];
  close: () => void;
}

async function startHungRedis(): Promise<HungRedis> {
  const sockets: Socket[] = [];
  const commands: string[] = [];
  const server: Server = createServer((socket) => {
    sockets.push(socket);
    socket.on('data', (chunk) => {
      // Answer the connection handshake in order (CLIENT SETINFO, then the
      // INFO ready check), and nothing after it
      for (const [, command] of chunk
        .toString()
        .matchAll(/\*\d+\r\n\$\d+\r\n([a-z]+)\r\n/gi)) {
        const name = command?.toLowerCase() ?? '';
        commands.push(name);
        if (name === 'client') socket.write('+OK\r\n');
        if (name === 'info') {
          const info = '# Server\r\nloading:0\r\n';
          socket.write(`$${info.length}\r\n${info}\r\n`);
        }
      }
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as { port: number };
  return {
    url: `redis://127.0.0.1:${port}`,
    commands,
    close: () => {
      sockets.forEach((socket) => socket.destroy());
      server.close();
    },
  };
}

describe('createRateLimitRedis with a Redis that stops replying', () => {
  let hung: HungRedis;
  let redis: Redis;

  beforeEach(async () => {
    jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    hung = await startHungRedis();
    redis = createRateLimitRedis(hung.url);
    await new Promise((resolve) => redis.once('ready', resolve));
  });

  afterEach(() => {
    redis.disconnect();
    hung.close();
    jest.restoreAllMocks();
  });

  it('lets the request through after the 500 ms command timeout', async () => {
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
    expect(Date.now() - started).toBeLessThan(1500);
  });

  it('can still shut down: quit() times out and the connection is dropped', async () => {
    const started = Date.now();
    const ended = new Promise((resolve) => redis.once('end', resolve));
    await redis.quit().catch(() => redis.disconnect());
    await ended;
    expect(Date.now() - started).toBeLessThan(1500);
  });

  it('resets the connection after a timeout and never resends the command', async () => {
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

    const closed = new Promise((resolve) => redis.once('close', resolve));
    await guard.canActivate(context);
    await closed;
    expect(redis.status).not.toBe('ready');

    // While reconnecting, the guard doesn't call Redis at all
    await guard.canActivate(context);

    await new Promise((resolve) => redis.once('ready', resolve));
    expect(hung.commands.filter((name) => name === 'incr')).toHaveLength(1);
    const { commandQueue } = redis as unknown as {
      commandQueue: { length: number };
    };
    expect(commandQueue.length).toBe(0);
  });
});
