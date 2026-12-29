import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import type { PortalStaffMember, PortalStaffResponse } from '@repo/contracts';
// The owner's connection: test data isn't held back by row-level security
import { prisma } from '@repo/db';
import { AppModule } from './../src/app.module';
import { setupApp } from './../src/app.setup';
import { SESSION_COOKIE_NAME } from './../src/auth/session.constants';
import { SessionService } from './../src/auth/session.service';
import { EmbeddingsService } from './../src/embeddings/embeddings.service';

// Needs Postgres and Redis with the seed loaded: run `npm run setup`. The
// people it adds, moves and removes, and one archived branch, are its own and
// are deleted at the end; seeded rows are only read.
describe('Owner portal staff (e2e)', () => {
  let app: INestApplication<App>;
  let sessions: SessionService;
  const sessionIds: string[] = [];
  const userIds: string[] = [];
  const run = randomUUID().slice(0, 8);

  let cedarId: string;
  let achrafieh: string; // Cedar & Thyme
  let hamra: string; // Cedar & Thyme, its seeded manager's branch
  let verdun: string; // Trattoria Sole
  let archived: string; // Cedar & Thyme, this suite's own
  let cedarOwnerId: string; // Memberships
  let cedarManagerId: string;
  let soleManagerId: string;

  let ownerCedar: string;
  let managerCedar: string;
  let ownerSole: string;
  let diner: string;
  let admin: string;

  const signIn = async (email: string) => {
    const user = await prisma.user.findUniqueOrThrow({ where: { email } });
    const sessionId = await sessions.createSession(user.id);
    sessionIds.push(sessionId);
    return `${SESSION_COOKIE_NAME}=${sessionId}`;
  };
  const newUser = async (
    name: string,
    data: { isConfirmed?: boolean; suspendedAt?: Date } = {},
  ) => {
    const user = await prisma.user.create({
      data: {
        firstName: name,
        lastName: 'Test',
        email: `staff-e2e-${run}-${name.toLowerCase()}@example.com`,
        isConfirmed: true,
        ...data,
      },
    });
    userIds.push(user.id);
    return user;
  };
  const branchId = async (externalId: string) =>
    (
      await prisma.branch.findFirstOrThrow({
        where: { externalSource: 'seed', externalId },
        select: { id: true },
      })
    ).id;
  const membershipId = async (email: string) =>
    (await prisma.membership.findFirstOrThrow({ where: { user: { email } } }))
      .id;

  const http = () => request(app.getHttpServer());
  const get = (path: string, cookie: string) =>
    http().get(path).set('Cookie', cookie);
  const add = (cookie: string, body: object) =>
    http().post('/portal/staff').set('Cookie', cookie).send(body);
  const move = (cookie: string, id: string, branch: string) =>
    http()
      .patch(`/portal/staff/${id}`)
      .set('Cookie', cookie)
      .send({ branchId: branch });
  const remove = (cookie: string, id: string) =>
    http().delete(`/portal/staff/${id}`).set('Cookie', cookie);
  const member = (body: unknown, email: string): PortalStaffMember => {
    const found = (body as PortalStaffResponse).items.find(
      (item) => item.email === email,
    );
    if (!found) throw new Error(`${email} isn't in the staff list`);
    return found;
  };

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(EmbeddingsService)
      .useValue({ queueBranch: jest.fn().mockResolvedValue(undefined) })
      .compile();
    app = moduleFixture.createNestApplication();
    setupApp(app);
    await app.init();
    sessions = app.get(SessionService);

    [achrafieh, hamra, verdun] = await Promise.all([
      branchId('cedar-achrafieh'),
      branchId('cedar-hamra'),
      branchId('sole-verdun'),
    ]);
    const { restaurantId, areaId } = await prisma.branch.findUniqueOrThrow({
      where: { id: hamra },
      select: { restaurantId: true, areaId: true },
    });
    cedarId = restaurantId;
    archived = (
      await prisma.branch.create({
        data: {
          name: `Staff E2E ${run}`,
          restaurantId,
          areaId,
          archivedAt: new Date(),
        },
      })
    ).id;

    cedarOwnerId = await membershipId('owner.cedar@example.com');
    cedarManagerId = await membershipId('manager.cedar@example.com');
    soleManagerId = await membershipId('manager.sole@example.com');
    ownerCedar = await signIn('owner.cedar@example.com');
    managerCedar = await signIn('manager.cedar@example.com');
    ownerSole = await signIn('owner.sole@example.com');
    diner = await signIn('member@example.com');
    admin = await signIn('admin@restaurant-discovery-app.local');
  });

  afterAll(async () => {
    await Promise.all(sessionIds.map((id) => sessions.deleteSession(id)));
    // Cascades to their memberships and claims
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    if (archived) {
      await prisma.branch.deleteMany({
        where: { id: archived, restaurantId: cedarId },
      });
    }
    await app.close();
    await prisma.$disconnect();
  });

  describe('who gets in', () => {
    it('refuses managers, diners and admins on every route', async () => {
      const body = { email: 'member@example.com', branchId: achrafieh };
      for (const cookie of [managerCedar, diner, admin]) {
        await get('/portal/staff', cookie).expect(403);
        await add(cookie, body).expect(403);
        await move(cookie, cedarManagerId, achrafieh).expect(403);
        await remove(cookie, cedarManagerId).expect(403);
      }
    });

    it('refuses visitors', () => http().get('/portal/staff').expect(401));
  });

  describe('tenant isolation', () => {
    it("lists only the owner's own staff, the owner first", async () => {
      const cedar = await get('/portal/staff', ownerCedar).expect(200);
      const { items } = cedar.body as PortalStaffResponse;
      expect(items[0]).toMatchObject({
        id: cedarOwnerId,
        role: 'OWNER',
        branch: null,
      });
      expect(member(cedar.body, 'manager.cedar@example.com')).toMatchObject({
        id: cedarManagerId,
        role: 'MANAGER',
        branch: { id: hamra },
      });
      expect(items.map((item) => item.email)).not.toContain(
        'manager.sole@example.com',
      );
    });

    it("answers 404 to Cedar & Thyme's owner on Trattoria Sole's staff", async () => {
      await move(ownerCedar, soleManagerId, achrafieh).expect(404);
      await remove(ownerCedar, soleManagerId).expect(404);
      await remove(ownerSole, cedarManagerId).expect(404);
      expect(
        await prisma.membership.findUnique({ where: { id: soleManagerId } }),
      ).toMatchObject({ branchId: verdun });
    });

    it("refuses another restaurant's branch", async () => {
      const person = await newUser('Isolated');
      await add(ownerCedar, { email: person.email, branchId: verdun }).expect(
        404,
      );
      await move(ownerCedar, cedarManagerId, verdun).expect(404);
    });
  });

  it('adds, moves and removes a manager, each applying on their next request', async () => {
    const person = await newUser('Nour', { isConfirmed: false });
    // One session throughout: they never sign in again
    const cookie = await signIn(person.email);
    await get('/portal/branches', cookie).expect(403);

    const branches = async () =>
      (
        (await get('/portal/branches', cookie).expect(200)).body as {
          items: { id: string }[];
        }
      ).items.map((item) => item.id);

    // The email as someone might type it
    const added = await add(ownerCedar, {
      email: ` ${person.email.toUpperCase()} `,
      branchId: hamra,
    }).expect(201);
    const { id } = member(added.body, person.email);
    expect(await branches()).toEqual([hamra]);

    const moved = await move(ownerCedar, id, achrafieh).expect(200);
    expect(member(moved.body, person.email).branch?.id).toBe(achrafieh);
    expect(await branches()).toEqual([achrafieh]);
    await get(`/portal/branches/${hamra}`, cookie).expect(404);

    const removed = await remove(ownerCedar, id).expect(200);
    expect(
      (removed.body as PortalStaffResponse).items.map((item) => item.email),
    ).not.toContain(person.email);
    await get('/portal/branches', cookie).expect(403);
    // Still a diner
    await get('/auth/me', cookie).expect(200);
    await remove(ownerCedar, id).expect(404);
  });

  describe('who can be added', () => {
    const refused = async (
      email: string,
      status: number,
      message: RegExp,
      branch = achrafieh,
    ) => {
      const response = await add(ownerCedar, {
        email,
        branchId: branch,
      }).expect(status);
      expect((response.body as { message: string }).message).toMatch(message);
    };

    it('says so when no account has the email', () =>
      refused(`nobody-${run}@example.com`, 404, /No Tawla account/));

    it('refuses staff, admins and suspended accounts', async () => {
      const suspended = await newUser('Suspended', { suspendedAt: new Date() });
      await refused(
        'manager.cedar@example.com',
        409,
        /already works for your restaurant/,
      );
      await refused('manager.sole@example.com', 409, /another restaurant/);
      await refused('admin@restaurant-discovery-app.local', 409, /admin/);
      await refused(suspended.email, 409, /suspended/);
    });

    it('refuses someone with an open claim until it is decided', async () => {
      const person = await newUser('Claimant');
      const unclaimed = await prisma.restaurant.findFirstOrThrow({
        where: { externalSource: 'seed', claimedAt: null },
      });
      const claim = await prisma.claim.create({
        data: {
          restaurantId: unclaimed.id,
          claimantId: person.id,
          businessName: 'Staff E2E',
          registrationNumber: `E2E-${run}`,
          contactPhone: '01 000 000',
        },
      });
      await refused(person.email, 409, /ownership claim/);

      await prisma.claim.update({
        where: { id: claim.id },
        data: { status: 'REJECTED' },
      });
      await add(ownerCedar, {
        email: person.email,
        branchId: achrafieh,
      }).expect(201);
    });

    it('refuses an archived branch', async () => {
      const person = await newUser('Archived');
      await refused(person.email, 409, /archived/, archived);
      await move(ownerCedar, cedarManagerId, archived).expect(409);
    });

    it('refuses a bad email or branch', async () => {
      for (const body of [
        { email: 'nope', branchId: achrafieh },
        { email: 'bad\0@example.com', branchId: achrafieh },
        { email: 'member@example.com', branchId: 'nope' },
        {},
      ]) {
        await add(ownerCedar, body).expect(400);
      }
    });

    it('gives one membership when two restaurants add the same person at once', async () => {
      const person = await newUser('Wanted');
      const responses = await Promise.all([
        add(ownerCedar, { email: person.email, branchId: achrafieh }),
        add(ownerSole, { email: person.email, branchId: verdun }),
      ]);
      expect(responses.map((response) => response.status).sort()).toEqual([
        201, 409,
      ]);
      expect(
        await prisma.membership.count({ where: { userId: person.id } }),
      ).toBe(1);
    });
  });

  it("keeps the owner's own membership", async () => {
    await move(ownerCedar, cedarOwnerId, achrafieh).expect(403);
    await remove(ownerCedar, cedarOwnerId).expect(403);
  });

  it('waits for a review of the branch by the same person, without a deadlock', async () => {
    const person = await newUser('Reviewer');
    const { adding } = await prisma.$transaction(async (tx) => {
      // What a review write does: it locks the branch, then its foreign keys
      // take KEY SHARE on the restaurant and the author
      const [{ pid }] = await tx.$queryRaw<
        [{ pid: number }]
      >`SELECT pg_backend_pid() AS pid FROM "Branch" WHERE "id" = ${hamra} FOR UPDATE`;
      const adding = add(ownerCedar, {
        email: person.email,
        branchId: hamra,
      }).then((response) => response);

      // Until adding them holds its own locks and waits for the branch
      let waiting = false;
      for (let tries = 0; !waiting && tries < 60; tries++) {
        await new Promise((resolve) => setTimeout(resolve, 50));
        const [{ count }] = await prisma.$queryRaw<
          [{ count: number }]
        >`SELECT count(*)::int AS count FROM pg_stat_activity WHERE ${pid}::int = ANY(pg_blocking_pids(pid))`;
        waiting = count > 0;
      }
      expect(waiting).toBe(true);
      await tx.$queryRaw`SELECT "id" FROM "Restaurant" WHERE "id" = ${cedarId} FOR KEY SHARE`;
      await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${person.id} FOR KEY SHARE`;
      // In an object: returned as it is, it would be awaited before the commit
      return { adding };
    });
    expect((await adding).status).toBe(201);
  });

  it('lets a branch be archived once its manager is moved', async () => {
    const person = await newUser('Mover');
    await prisma.branch.updateMany({
      where: { id: archived, restaurantId: cedarId },
      data: { archivedAt: null },
    });
    const added = await add(ownerCedar, {
      email: person.email,
      branchId: archived,
    }).expect(201);
    const archive = () =>
      http()
        .post(`/portal/branches/${archived}/archive`)
        .set('Cookie', ownerCedar);
    await archive().expect(409);
    await move(
      ownerCedar,
      member(added.body, person.email).id,
      achrafieh,
    ).expect(200);
    await archive().expect(201);
  });
});
