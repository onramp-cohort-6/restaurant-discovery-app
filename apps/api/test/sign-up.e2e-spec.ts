import { randomUUID } from 'node:crypto';
import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { meResponseSchema, type MeResponse } from '@repo/contracts';
// The owner's connection, as in the other suites
import { prisma } from '@repo/db';
import { AppModule } from './../src/app.module';
import { setupApp } from './../src/app.setup';
import { SessionService } from './../src/auth/session.service';

// Needs Postgres, Redis and the seed's cuisines. Creates its own accounts and
// deletes them at the end.
describe('Sign-up (e2e)', () => {
  let app: INestApplication<App>;
  const run = randomUUID();
  const newEmail = () => `sign-up-${run}-${randomUUID()}@example.com`;

  const signUp = (body: object) =>
    request(app.getHttpServer()).post('/auth/sign-up').send(body);
  const maya = (email: string) => ({
    firstName: 'Maya',
    lastName: 'Haddad',
    email,
  });
  const findUser = (email: string) =>
    prisma.user.findUniqueOrThrow({
      where: { email },
      include: { magicLinks: true },
    });
  const me = async (cookie: string): Promise<MeResponse> => {
    const response = await request(app.getHttpServer())
      .get('/auth/me')
      .set('Cookie', cookie)
      .expect(200);
    return meResponseSchema.parse(response.body);
  };
  const pickCuisines = (cookie: string, cuisineSlugs: string[]) =>
    request(app.getHttpServer())
      .put('/account/cuisines')
      .set('Cookie', cookie)
      .send({ cuisineSlugs });

  // Follows the emailed link and returns the session cookie
  async function openLink(email: string): Promise<string> {
    const { magicLinks } = await findUser(email);
    const link = magicLinks.find(({ usedAt }) => !usedAt);
    const response = await request(app.getHttpServer())
      .post('/auth/magic-link/verify')
      .send({ token: link?.token })
      .expect(200);
    const cookie = response.headers['set-cookie']?.[0]?.split(';')[0];
    if (!cookie) throw new Error('No session cookie');
    return cookie;
  }

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleFixture.createNestApplication();
    setupApp(app);
    await app.init();
  });

  afterAll(async () => {
    try {
      const users = await prisma.user.findMany({
        where: { email: { startsWith: `sign-up-${run}-` } },
        select: { id: true },
      });
      for (const { id } of users) {
        await app.get(SessionService).deleteAllUserSessions(id);
        await prisma.user.delete({ where: { id } });
      }
    } finally {
      await app.close();
      await prisma.$disconnect();
    }
  });

  it('goes from sign-up to a session and saved cuisines', async () => {
    const email = newEmail();
    await signUp(maya(email.toUpperCase())).expect(200, { success: true });
    expect(await findUser(email)).toMatchObject({
      firstName: 'Maya',
      lastName: 'Haddad',
      role: 'MEMBER',
      isConfirmed: false,
    });

    const cookie = await openLink(email);
    expect(await me(cookie)).toMatchObject({
      email,
      name: 'Maya Haddad',
      firstName: 'Maya',
      lastName: 'Haddad',
      isConfirmed: true,
      membership: null,
      needsCuisines: true,
    });

    await pickCuisines(cookie, ['italian', 'japanese', 'lebanese']).expect(200);
    expect((await me(cookie)).needsCuisines).toBe(false);

    // Picking again replaces the first picks
    const second = ['french', 'italian', 'seafood'];
    await pickCuisines(cookie, second).expect(200, { cuisineSlugs: second });
    const saved = await prisma.userCuisine.findMany({
      where: { user: { email } },
      select: { cuisine: { select: { slug: true } } },
    });
    expect(saved.map(({ cuisine }) => cuisine.slug).sort()).toEqual(second);
  });

  it('ignores a role or a confirmed flag in the request', async () => {
    const email = newEmail();
    await signUp({
      ...maya(email),
      role: 'SUPER_ADMIN',
      isConfirmed: true,
    }).expect(200);
    expect(await findUser(email)).toMatchObject({
      role: 'MEMBER',
      isConfirmed: false,
    });
  });

  it('answers the same for a confirmed account and leaves it alone', async () => {
    const email = newEmail();
    await prisma.user.create({
      data: {
        email,
        firstName: 'Original',
        lastName: 'Name',
        isConfirmed: true,
      },
    });
    await signUp(maya(email)).expect(200, { success: true });

    const user = await findUser(email);
    expect(user).toMatchObject({ firstName: 'Original', lastName: 'Name' });
    expect(user.magicLinks).toHaveLength(1);
  });

  it('takes the latest name for an unconfirmed account, and its last link', async () => {
    const email = newEmail();
    await signUp(maya(email)).expect(200);
    await signUp({ ...maya(email), firstName: 'Mia' }).expect(200);

    const user = await findUser(email);
    expect(user).toMatchObject({ firstName: 'Mia', lastName: 'Haddad' });
    expect(user.magicLinks.filter(({ usedAt }) => !usedAt)).toHaveLength(1);
  });

  it('answers the same for a suspended account, with no link', async () => {
    const email = newEmail();
    await prisma.user.create({
      data: {
        email,
        firstName: 'Original',
        lastName: 'Name',
        suspendedAt: new Date(),
      },
    });
    await signUp(maya(email)).expect(200, { success: true });

    const user = await findUser(email);
    expect(user).toMatchObject({ firstName: 'Original', lastName: 'Name' });
    expect(user.magicLinks).toHaveLength(0);
  });

  it('creates one account for simultaneous sign-ups', async () => {
    const email = newEmail();
    const responses = await Promise.all(
      Array.from({ length: 5 }, () => signUp(maya(email))),
    );
    expect(responses.map(({ status }) => status)).toEqual(Array(5).fill(200));
    expect(await prisma.user.count({ where: { email } })).toBe(1);
  });

  it.each([
    ['no first name', { firstName: '  ' }],
    ['no last name', { lastName: '' }],
    ['a name that is too long', { firstName: 'a'.repeat(51) }],
    ['a null byte', { lastName: 'Had\0dad' }],
    ['a line break', { firstName: 'Maya\nHello' }],
    ['a bad email', { email: 'not-an-email' }],
    ['an email that is too long', { email: `${'a'.repeat(243)}@example.com` }],
  ])('refuses %s', async (_label, change) => {
    await signUp({ ...maya(newEmail()), ...change }).expect(400);
  });

  it('refuses bad picks and visitors', async () => {
    const email = newEmail();
    await signUp(maya(email)).expect(200);
    const cookie = await openLink(email);

    for (const picks of [
      ['italian', 'japanese'],
      ['italian', 'italian', 'japanese'],
      ['italian', 'japanese', 'not-a-cuisine'],
      ['italian', 'japanese', 'other'],
    ]) {
      await pickCuisines(cookie, picks).expect(400);
    }
    expect((await me(cookie)).needsCuisines).toBe(true);

    await request(app.getHttpServer())
      .put('/account/cuisines')
      .send({ cuisineSlugs: ['italian', 'japanese', 'lebanese'] })
      .expect(401);
  });

  it('keeps 3 picks when two saves arrive at once', async () => {
    const email = newEmail();
    await signUp(maya(email)).expect(200);
    const cookie = await openLink(email);

    const responses = await Promise.all([
      pickCuisines(cookie, ['italian', 'japanese', 'lebanese']),
      pickCuisines(cookie, ['french', 'italian', 'seafood']),
    ]);
    expect(responses.map(({ status }) => status)).toEqual([200, 200]);
    expect(await prisma.userCuisine.count({ where: { user: { email } } })).toBe(
      3,
    );
  });
});
