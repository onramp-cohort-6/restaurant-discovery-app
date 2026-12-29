import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type Redis from 'ioredis';
import request from 'supertest';
import { App } from 'supertest/types';
import type {
  AdminRestaurantListResponse,
  AdminUserListResponse,
  AdminUserResponse,
} from '@repo/contracts';
// The owner's connection: test data isn't held back by row-level security
import { prisma } from '@repo/db';
import { AppModule } from './../src/app.module';
import { setupApp } from './../src/app.setup';
import { SESSION_COOKIE_NAME } from './../src/auth/session.constants';
import { SessionService } from './../src/auth/session.service';

// Needs Postgres and Redis with the seed loaded: run `npm run setup`. The
// accounts and restaurants it changes are its own and are deleted at the end.
describe('Admin restaurants and users (e2e)', () => {
  let app: INestApplication<App>;
  let sessions: SessionService;
  const run = randomUUID().slice(0, 8);
  const userIds: string[] = [];
  const restaurantIds: string[] = [];
  let admin: Person;
  let outsider: Person;
  let owner: Person;
  let manager: Person;
  let claimant: Person;
  let claimedId: string;
  let unclaimedId: string;

  interface Person {
    id: string;
    email: string;
    cookie: string;
  }

  const signIn = async (userId: string) =>
    `${SESSION_COOKIE_NAME}=${await sessions.createSession(userId)}`;

  const newUser = async (
    name: string,
    role: 'MEMBER' | 'SUPER_ADMIN' = 'MEMBER',
  ): Promise<Person> => {
    const email = `admin-e2e-${run}-${name.toLowerCase()}@example.com`;
    const { id } = await prisma.user.create({
      data: { firstName: name, lastName: run, email, role, isConfirmed: true },
    });
    userIds.push(id);
    return { id, email, cookie: await signIn(id) };
  };
  const newRestaurant = async (name: string, claimedAt: Date | null) => {
    const [cuisine, area] = await Promise.all([
      prisma.cuisine.findFirstOrThrow(),
      prisma.area.findFirstOrThrow(),
    ]);
    const restaurant = await prisma.restaurant.create({
      data: {
        name: `${name} ${run}`,
        cuisineId: cuisine.id,
        claimedAt,
        branches: {
          create: [
            { name: `${name} main ${run}`, areaId: area.id },
            { name: `${name} old`, areaId: area.id, archivedAt: new Date() },
          ],
        },
      },
      include: { branches: { where: { archivedAt: null } } },
    });
    restaurantIds.push(restaurant.id);
    return { id: restaurant.id, branchId: restaurant.branches[0]!.id };
  };
  const openClaim = (claimantId: string, restaurantId: string) =>
    prisma.claim.create({
      data: {
        claimantId,
        restaurantId,
        businessName: 'E2E',
        registrationNumber: '1',
        contactPhone: '1',
      },
    });

  const http = () => request(app.getHttpServer());
  const get = (path: string, cookie = admin.cookie) =>
    http().get(path).set('Cookie', cookie);
  const change = (id: string, action: string, cookie = admin.cookie) =>
    http().post(`/admin/users/${id}/${action}`).set('Cookie', cookie);
  const setRole = (id: string, role: string, cookie = admin.cookie) =>
    http().put(`/admin/users/${id}/role`).set('Cookie', cookie).send({ role });

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleFixture.createNestApplication();
    setupApp(app);
    await app.init();
    sessions = app.get(SessionService);

    admin = await newUser('Admin', 'SUPER_ADMIN');
    const claimed = await newRestaurant('Claimed', new Date());
    claimedId = claimed.id;
    unclaimedId = (await newRestaurant('Ownerless', null)).id;
    outsider = await newUser('Outsider');
    owner = await newUser('StaffOWNER');
    manager = await newUser('StaffMANAGER');
    claimant = await newUser('Claimant');
    await prisma.membership.createMany({
      data: [
        { userId: owner.id, restaurantId: claimedId, role: 'OWNER' },
        {
          userId: manager.id,
          restaurantId: claimedId,
          role: 'MANAGER',
          branchId: claimed.branchId,
        },
      ],
    });
    await openClaim(claimant.id, unclaimedId);
  });

  afterAll(async () => {
    for (const id of userIds) await sessions.deleteAllUserSessions(id);
    await prisma.restaurant.deleteMany({
      where: { id: { in: restaurantIds } },
    });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await app.close();
    await prisma.$disconnect();
  });

  describe('who gets in', () => {
    const routes: [string, string][] = [
      ['get', '/admin/restaurants'],
      ['get', '/admin/users'],
      ['post', `/admin/users/${randomUUID()}/suspend`],
      ['post', `/admin/users/${randomUUID()}/reinstate`],
      ['put', `/admin/users/${randomUUID()}/role`],
    ];
    const call = ([method, path]: [string, string]) =>
      http()[method as 'get' | 'post' | 'put'](path);

    it('answers 401 to a visitor and 403 to a diner, an owner and a manager', async () => {
      const cookies = [outsider, owner, manager].map((p) => p.cookie);
      for (const route of routes) {
        await call(route).expect(401);
        for (const cookie of cookies) {
          await call(route).set('Cookie', cookie).expect(403);
        }
      }
    });
  });

  describe('restaurants', () => {
    it('finds a restaurant by its name, a branch or its owner', async () => {
      for (const q of [
        `claimed ${run}`,
        `claimed main ${run}`,
        `staffowner ${run}`,
      ]) {
        const res = await get(
          `/admin/restaurants?q=${encodeURIComponent(q)}`,
        ).expect(200);
        const body = res.body as AdminRestaurantListResponse;
        expect(body).toMatchObject({ total: 1, branchTotal: 1, page: 1 });
        expect(body.items[0]).toMatchObject({
          id: claimedId,
          branchCount: 1,
          archivedBranchCount: 1,
          owner: { name: `StaffOWNER ${run}`, suspended: false },
          openClaims: 0,
          lastImport: null,
        });
      }
    });

    it('filters claimed and unclaimed, and counts the open claims', async () => {
      const list = async (claimed: boolean) =>
        (
          await get(`/admin/restaurants?q=${run}&claimed=${claimed}`).expect(
            200,
          )
        ).body as AdminRestaurantListResponse;
      expect((await list(true)).items.map((r) => r.id)).toEqual([claimedId]);
      const unclaimed = await list(false);
      expect(unclaimed.items.map((r) => r.id)).toEqual([unclaimedId]);
      expect(unclaimed.items[0]).toMatchObject({ owner: null, openClaims: 1 });
    });

    it('treats % as a character, and refuses bad queries', async () => {
      const res = await get(`/admin/restaurants?q=%25${run}`).expect(200);
      expect((res.body as AdminRestaurantListResponse).total).toBe(0);
      await get('/admin/restaurants?q=%00').expect(400);
      await get('/admin/restaurants?page=0').expect(400);
    });
  });

  describe('users', () => {
    it('finds by email and filters by account type', async () => {
      const find = async (query: string) =>
        (await get(`/admin/users?q=${run}&${query}`).expect(200))
          .body as AdminUserListResponse;

      const managers = await find('type=MANAGER');
      expect(managers.items).toEqual([
        expect.objectContaining({
          email: `admin-e2e-${run}-staffmanager@example.com`,
          membership: {
            role: 'MANAGER',
            restaurantName: `Claimed ${run}`,
            branchName: `Claimed main ${run}`,
          },
        }),
      ]);
      expect((await find('type=OWNER')).total).toBe(1);
      expect((await find('type=ADMIN')).items.map((u) => u.id)).toEqual([
        admin.id,
      ]);
      const diners = await find('type=DINER');
      expect(diners.items.map((u) => u.name)).toContain(`Outsider ${run}`);
      expect(diners.items.every((u) => u.membership === null)).toBe(true);
      await get('/admin/users?type=BOSS').expect(400);
    });

    it('suspends a user on every device, and an old cookie stays dead after reinstating', async () => {
      const diner = await newUser('Suspended');
      const phone = await signIn(diner.id);
      await get('/auth/me', diner.cookie).expect(200);

      const res = await change(diner.id, 'suspend').expect(200);
      expect((res.body as AdminUserResponse).suspendedAt).not.toBeNull();
      expect(await prisma.session.count({ where: { userId: diner.id } })).toBe(
        0,
      );
      await get('/auth/me', diner.cookie).expect(401);

      // No sign-in while suspended
      await expect(signIn(diner.id)).rejects.toThrow('suspended');
      // A request that raced the suspension put its session back in the cache
      const sessionId = phone.split('=')[1]!;
      await app.get<Redis>('REDIS_CLIENT').setex(
        `session:${sessionId}`,
        60,
        JSON.stringify({
          userId: diner.id,
          expiresAt: new Date(Date.now() + 60_000),
        }),
      );
      await change(diner.id, 'reinstate').expect(200);
      for (const cookie of [diner.cookie, phone]) {
        await get('/auth/me', cookie).expect(401);
      }
      await get('/auth/me', await signIn(diner.id)).expect(200);
    });

    it('refuses to change your own account', async () => {
      await change(admin.id, 'suspend').expect(403);
      await setRole(admin.id, 'MEMBER').expect(403);
      await get('/auth/me').expect(200);
    });

    it('answers 404 for an unknown user and 400 for a bad role', async () => {
      await change(randomUUID(), 'suspend').expect(404);
      await setRole(randomUUID(), 'OWNER').expect(400);
    });

    it('lets only one of two admins suspending each other succeed', async () => {
      const [a, b] = [
        await newUser('Duel1', 'SUPER_ADMIN'),
        await newUser('Duel2', 'SUPER_ADMIN'),
      ];
      const results = await Promise.all([
        change(b.id, 'suspend', a.cookie),
        change(a.id, 'suspend', b.cookie),
      ]);
      // The loser is refused under the lock (403), or already signed out (401)
      const statuses = results.map((r) => r.status).sort();
      expect(statuses[0]).toBe(200);
      expect([401, 403]).toContain(statuses[1]);
      expect(
        await prisma.user.count({
          where: { id: { in: [a.id, b.id] }, suspendedAt: null },
        }),
      ).toBe(1);
    });

    it('gives and removes admin access, from the next request', async () => {
      const diner = await newUser('Promoted');
      await get('/admin/users', diner.cookie).expect(403);
      await setRole(diner.id, 'SUPER_ADMIN').expect(200);
      await get('/admin/users', diner.cookie).expect(200);
      await setRole(diner.id, 'MEMBER').expect(200);
      await get('/admin/users', diner.cookie).expect(403);
    });

    it('refuses admin access for staff, a claimant and a suspended account', async () => {
      const suspended = await newUser('Blocked');
      await change(suspended.id, 'suspend').expect(200);
      for (const id of [owner.id, manager.id, claimant.id, suspended.id]) {
        await setRole(id, 'SUPER_ADMIN').expect(409);
      }
    });
  });
});
