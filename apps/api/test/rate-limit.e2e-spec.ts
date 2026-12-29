import { randomUUID } from 'node:crypto';
import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ServiceUnavailableException } from '@nestjs/common';
import type Redis from 'ioredis';
import request from 'supertest';
import { App } from 'supertest/types';
import { AiService } from './../src/ai/ai.service';
import { AppModule } from './../src/app.module';
import { setupApp } from './../src/app.setup';
import { SESSION_COOKIE_NAME } from './../src/auth/session.constants';
import { SessionService } from './../src/auth/session.service';
import { PrismaService } from './../src/database/prisma.service';
import {
  RATE_LIMIT_OPTIONS,
  RATE_LIMIT_REDIS,
  type RateLimitOptions,
} from './../src/rate-limit/rate-limit.constants';

describe('Rate limits (e2e)', () => {
  let app: INestApplication<App>;
  let redis: Redis;
  // Limits are off in tests by default; this suite turns them on, with its
  // own key prefix per test so counts never leak between tests or into dev
  const options: RateLimitOptions = { enabled: true, keyPrefix: '' };
  const prefixes: string[] = [];
  const userIds: string[] = [];
  // Never calls OpenAI: every search fails, so the daily limit gives it back
  const fakeAi = {
    isEnabled: true,
    extract: jest.fn(() => Promise.reject(new ServiceUnavailableException())),
    embed: jest.fn(() => Promise.resolve([[]])),
  };

  const magicLink = (email: string) =>
    request(app.getHttpServer()).post('/auth/magic-link').send({ email });
  const randomEmail = () => `rate-limit-${randomUUID()}@example.com`;
  const signIn = async () => {
    const { id } = await app.get(PrismaService).user.create({
      data: { email: randomEmail(), firstName: 'Rate', lastName: 'Limit' },
    });
    userIds.push(id);
    const session = await app.get(SessionService).createSession(id);
    return `${SESSION_COOKIE_NAME}=${session}`;
  };

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(RATE_LIMIT_OPTIONS)
      .useValue(options)
      .overrideProvider(AiService)
      .useValue(fakeAi)
      .compile();

    app = moduleFixture.createNestApplication();
    setupApp(app);
    await app.init();
    redis = app.get(RATE_LIMIT_REDIS);
    // The client fails fast instead of queuing, so wait for the connection:
    // a request before it would go through uncounted
    if (redis.status !== 'ready') {
      await new Promise((resolve) => redis.once('ready', resolve));
    }
  });

  beforeEach(() => {
    options.keyPrefix = `ratelimit-test:${randomUUID()}:`;
    prefixes.push(options.keyPrefix);
  });

  afterAll(async () => {
    // Close the app even if cleanup fails; the cleanup error still fails the run
    try {
      for (const prefix of prefixes) {
        const keys = await redis.keys(`${prefix}*`);
        if (keys.length) await redis.del(...keys);
      }
      for (const id of userIds) {
        await app.get(SessionService).deleteAllUserSessions(id);
        await app.get(PrismaService).user.delete({ where: { id } });
      }
    } finally {
      await app.close();
    }
  });

  it('sends at most 3 sign-in links to one address in 15 minutes', async () => {
    const email = randomEmail();
    for (let i = 0; i < 3; i++) await magicLink(email).expect(200);

    const refused = await magicLink(email.toUpperCase()).expect(429);
    const body = refused.body as { statusCode: number; message: string };
    expect(body.statusCode).toBe(429);
    expect(body.message).toMatch(/^Too many requests\. Try again in /);
    expect(Number(refused.headers['retry-after'])).toBeGreaterThan(0);

    // Another address from the same IP is still fine
    await magicLink(randomEmail()).expect(200);
  });

  it('counts sign-ups apart from sign-in links, and only valid ones', async () => {
    const email = randomEmail();
    const signUp = (names: object = { firstName: 'Rate', lastName: 'Limit' }) =>
      request(app.getHttpServer())
        .post('/auth/sign-up')
        .send({ ...names, email });

    // Neither sign-in attempts nor refused forms use up the sign-ups
    for (let i = 0; i < 3; i++) await magicLink(email).expect(200);
    await magicLink(email).expect(429);
    for (let i = 0; i < 3; i++) await signUp({}).expect(400);

    await signUp().expect(200);
    const { id } = await app
      .get(PrismaService)
      .user.findUniqueOrThrow({ where: { email } });
    userIds.push(id);
    await signUp().expect(200);
    await signUp().expect(200);
    await signUp().expect(429);
  });

  it('accepts at most 30 sign-in requests from one IP in 15 minutes', async () => {
    for (let i = 0; i < 30; i++) await magicLink(randomEmail()).expect(200);
    await magicLink(randomEmail()).expect(429);
  });

  it('allows 120 browse requests a minute per IP, shared across browse routes', async () => {
    for (let i = 0; i < 120; i++) {
      await request(app.getHttpServer()).get('/catalogue/options').expect(200);
    }
    await request(app.getHttpServer()).get('/branches').expect(429);
    await request(app.getHttpServer()).get('/catalogue/options').expect(429);
  });

  it('allows 10 AI searches a minute per user, failed ones included', async () => {
    const [rita, sami] = [await signIn(), await signIn()];
    const search = (cookie: string) =>
      request(app.getHttpServer())
        .post('/ai-search')
        .set('Cookie', cookie)
        .send({ query: 'dinner' });

    for (let i = 0; i < 10; i++) await search(rita).expect(503);
    const refused = await search(rita).expect(429);
    expect(Number(refused.headers['retry-after'])).toBeGreaterThan(0);
    expect(fakeAi.extract).toHaveBeenCalledTimes(10);

    // Someone else on the same IP can still search
    await search(sami).expect(503);
    // and reading the daily limit isn't a search
    const quota = await request(app.getHttpServer())
      .get('/ai-search/quota')
      .set('Cookie', rita)
      .expect(200);
    expect(quota.body).toMatchObject({ remainingToday: 30 });
  });

  it('keeps each policy separate and leaves other routes alone', async () => {
    for (let i = 0; i < 30; i++) await magicLink(randomEmail()).expect(200);
    await magicLink(randomEmail()).expect(429);

    // The sign-in limit is used up, but browsing has its own count
    await request(app.getHttpServer()).get('/catalogue/options').expect(200);
    // and a route without @RateLimit answers as usual: 401, never 429
    await request(app.getHttpServer()).get('/auth/me').expect(401);
  });
});
