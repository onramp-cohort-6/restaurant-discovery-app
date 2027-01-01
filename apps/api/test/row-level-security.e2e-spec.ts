import { randomUUID } from 'crypto';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
// The owner's connection: it skips row-level security, so it sets up the data
// and checks what is really stored. An empty answer from the API's own
// connection could just mean the rows are hidden.
import { prisma as owner } from '@repo/db';
import { AppModule } from './../src/app.module';
import { setupApp } from './../src/app.setup';
import { SESSION_COOKIE_NAME } from './../src/auth/session.constants';
import { SessionService } from './../src/auth/session.service';
import { NO_LONGER_ADMIN } from './../src/claims/lock-claimant';
import { PrismaService } from './../src/database/prisma.service';
import { TenantScopeError } from './../src/database/tenant-scope';
import { toVectorLiteral } from './../src/embeddings/vector-literal';
import { VectorSearchService } from './../src/embeddings/vector-search.service';
import { adminScope } from './../src/portal/editor-scope';
import {
  BRANCH_HAS_MANAGER,
  BRANCH_HAS_MANAGER_ADMIN,
  PortalBranchesService,
} from './../src/portal/portal-branches.service';
import { WORKS_ELSEWHERE } from './../src/portal/portal-staff.service';

interface TestRestaurant {
  id: string;
  ownerId: string;
  managerId: string;
  /** The manager's branch, with the review and its AI rows */
  branchId: string;
  otherBranchId: string;
  reviewId: string;
}

const PRIVATE_TABLES = [
  'Membership',
  'ReviewEmbedding',
  'ReviewMention',
  'BranchInsight',
];
const INSIGHT_TABLES = PRIVATE_TABLES.slice(1);

/** Thrown at the end of a transaction so it rolls back. */
class Rollback extends Error {}

// Postgres's "insufficient privilege" and "violates row-level security policy"
const REFUSED = /42501/;

// Needs Postgres and Redis with the migrations applied: run `npm run setup` first
describe('Row-level security (e2e)', () => {
  let app: INestApplication<App>;
  // The API's own client, on the restricted role
  let api: PrismaService;
  let sessions: SessionService;
  let a: TestRestaurant;
  let b: TestRestaurant;
  let adminId: string;
  let dinerId: string;
  const userIds: string[] = [];
  const restaurantIds: string[] = [];
  const vector = Array<number>(1536).fill(0.5);

  type Db = Pick<PrismaService, '$queryRawUnsafe'>;
  /** Every row the client sees, as raw SQL without a WHERE */
  const restaurantsIn = async (db: Db, table: string) => {
    const rows = await db.$queryRawUnsafe<{ restaurantId: string }[]>(
      `SELECT "restaurantId" FROM "${table}"`,
    );
    return [...new Set(rows.map((row) => row.restaurantId))];
  };

  async function newUser(role: 'MEMBER' | 'SUPER_ADMIN' = 'MEMBER') {
    const { id } = await owner.user.create({
      data: {
        email: `rls-${randomUUID()}@example.com`,
        firstName: 'RLS',
        lastName: 'Test',
        role,
      },
    });
    userIds.push(id);
    return id;
  }

  async function newRestaurant(name: string): Promise<TestRestaurant> {
    const [cuisine, area, ownerId, managerId] = await Promise.all([
      owner.cuisine.findFirstOrThrow(),
      owner.area.findFirstOrThrow(),
      newUser(),
      newUser(),
    ]);
    const { id } = await owner.restaurant.create({
      data: { name, cuisineId: cuisine.id, claimedAt: new Date() },
    });
    restaurantIds.push(id);
    const newBranch = () =>
      owner.branch.create({
        data: { name, restaurantId: id, areaId: area.id },
      });
    const [branch, other] = [await newBranch(), await newBranch()];
    const ids = { restaurantId: id, branchId: branch.id };
    await owner.membership.createMany({
      data: [
        { userId: ownerId, restaurantId: id, role: 'OWNER' },
        { userId: managerId, ...ids, role: 'MANAGER' },
      ],
    });
    const review = await owner.review.create({
      data: {
        ...ids,
        source: 'IMPORT',
        authorName: 'Test',
        rating: 4,
        body: 'Good',
      },
    });
    await owner.reviewMention.create({
      data: {
        ...ids,
        reviewId: review.id,
        aspect: 'FOOD',
        sentiment: 'POSITIVE',
        detail: 'Good food',
        reviewCreatedAt: review.createdAt,
      },
    });
    // The same vector everywhere: only the scope tells the restaurants apart
    await owner.$executeRaw`
      INSERT INTO "ReviewEmbedding"
        ("id", "reviewId", "branchId", "restaurantId", "embedding", "model", "updatedAt")
      VALUES (${randomUUID()}, ${review.id}, ${branch.id}, ${id},
        ${toVectorLiteral(vector)}::vector, 'text-embedding-3-small', now())`;
    await owner.branchInsight.create({ data: insight(ids) });
    return {
      id,
      ownerId,
      managerId,
      branchId: branch.id,
      otherBranchId: other.id,
      reviewId: review.id,
    };
  }

  const insight = (
    ids: { restaurantId: string; branchId: string },
    month = '01',
  ) => ({
    ...ids,
    periodStart: new Date(`2026-${month}-01`),
    periodEnd: new Date(`2026-${month}-28`),
    summary: 'Good food',
    praise: [],
    complaints: [],
    generatedAt: new Date(),
  });

  const cookieFor = async (userId: string) =>
    `${SESSION_COOKIE_NAME}=${await sessions.createSession(userId)}`;

  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleFixture.createNestApplication();
    setupApp(app);
    await app.init();
    api = app.get(PrismaService);
    sessions = app.get(SessionService);

    a = await newRestaurant('RLS A');
    b = await newRestaurant('RLS B');
    adminId = await newUser('SUPER_ADMIN');
    dinerId = await newUser();
  });

  afterAll(async () => {
    for (const id of userIds) await sessions.deleteAllUserSessions(id);
    await owner.restaurant.deleteMany({ where: { id: { in: restaurantIds } } });
    await owner.user.deleteMany({ where: { id: { in: userIds } } });
    await app.close();
    await owner.$disconnect();
  });

  describe("the API's connection", () => {
    it('is a role that can’t skip row-level security', async () => {
      const [role] = await api.$queryRaw<unknown[]>`
        SELECT rolname, rolsuper, rolbypassrls, rolcreaterole, rolcreatedb
        FROM pg_roles WHERE rolname = current_user`;
      expect(role).toEqual({
        rolname: 'restaurant_discovery_app_api',
        rolsuper: false,
        rolbypassrls: false,
        rolcreaterole: false,
        rolcreatedb: false,
      });
    });

    it('can’t turn it off, or empty a table past it', async () => {
      for (const table of PRIVATE_TABLES) {
        await expect(
          api.$executeRawUnsafe(
            `ALTER TABLE "${table}" DISABLE ROW LEVEL SECURITY`,
          ),
        ).rejects.toThrow(REFUSED);
        await expect(
          api.$executeRawUnsafe(`TRUNCATE "${table}"`),
        ).rejects.toThrow(REFUSED);
      }
      await expect(
        api.$queryRaw`SELECT * FROM "_prisma_migrations"`,
      ).rejects.toThrow(REFUSED);
    });

    it('stops the API when it is the owner’s instead', async () => {
      const restricted = process.env.APP_DATABASE_URL;
      process.env.APP_DATABASE_URL = process.env.DATABASE_URL ?? '';
      const wrong = new PrismaService();
      process.env.APP_DATABASE_URL = restricted;
      await expect(wrong.onModuleInit()).rejects.toThrow(
        'Row-level security is off',
      );
      await wrong.$disconnect();
    });

    it('reaches a table a later migration adds', async () => {
      await owner.$executeRaw`CREATE TABLE "RlsLaterTable" ("id" serial PRIMARY KEY)`;
      try {
        await api.$executeRaw`INSERT INTO "RlsLaterTable" DEFAULT VALUES`;
        expect(await api.$queryRaw`SELECT * FROM "RlsLaterTable"`).toEqual([
          { id: 1 },
        ]);
      } finally {
        await owner.$executeRaw`DROP TABLE "RlsLaterTable"`;
      }
    });
  });

  describe('with nobody set', () => {
    it.each(PRIVATE_TABLES)('shows no row of %s', async (table) => {
      expect(await restaurantsIn(owner, table)).toEqual(
        expect.arrayContaining([a.id, b.id]),
      );
      expect(await restaurantsIn(api, table)).toEqual([]);
    });

    it('refuses a new row', async () => {
      await expect(
        api.membership.create({
          data: { userId: dinerId, restaurantId: a.id, role: 'OWNER' },
        }),
      ).rejects.toThrow(REFUSED);
    });

    it('still reads and writes public data', async () => {
      expect(await api.review.count({ where: { restaurantId: a.id } })).toBe(1);
    });
  });

  describe('acting for restaurant A', () => {
    it.each(PRIVATE_TABLES)('shows A’s rows of %s only', async (table) => {
      const db = api.actingAs({ restaurantId: a.id });
      expect(await restaurantsIn(db, table)).toEqual([a.id]);
      expect(await db.$transaction((tx) => restaurantsIn(tx, table))).toEqual([
        a.id,
      ]);
    });

    it('can’t change or delete B’s staff and insights', async () => {
      const db = api.actingAs({ restaurantId: a.id });
      const where = { restaurantId: b.id };
      expect(await db.membership.deleteMany({ where })).toEqual({ count: 0 });
      expect(await db.branchInsight.deleteMany({ where })).toEqual({
        count: 0,
      });
      expect(
        await db.reviewMention.updateMany({ where, data: { detail: 'x' } }),
      ).toEqual({ count: 0 });
      expect(await owner.membership.count({ where })).toBe(2);
      expect(await owner.branchInsight.count({ where })).toBe(1);
    });

    it('can’t add a row to B, or move one there', async () => {
      const db = api.actingAs({ restaurantId: a.id });
      await expect(
        db.membership.create({
          data: { userId: dinerId, restaurantId: b.id, role: 'OWNER' },
        }),
      ).rejects.toThrow(REFUSED);
      await expect(
        db.branchInsight.create({
          data: insight({ restaurantId: b.id, branchId: b.branchId }, '03'),
        }),
      ).rejects.toThrow(REFUSED);
      await expect(
        db.membership.updateMany({
          where: { userId: a.managerId },
          data: { restaurantId: b.id, branchId: b.branchId },
        }),
      ).rejects.toThrow(REFUSED);
    });
  });

  describe('acting for a person', () => {
    it('shows an owner their own membership, and no insight', async () => {
      const db = api.actingAs({ userId: a.ownerId });
      expect(await db.membership.findMany()).toMatchObject([
        { userId: a.ownerId, restaurantId: a.id },
      ]);
      for (const table of INSIGHT_TABLES) {
        expect(await restaurantsIn(db, table)).toEqual([]);
      }
    });

    it('doesn’t let them change it', async () => {
      const db = api.actingAs({ userId: a.managerId });
      expect(
        await db.membership.updateMany({
          data: { branchId: a.otherBranchId },
        }),
      ).toEqual({ count: 0 });
      await expect(
        api.actingAs({ userId: dinerId }).membership.create({
          data: { userId: dinerId, restaurantId: a.id, role: 'OWNER' },
        }),
      ).rejects.toThrow(REFUSED);
    });

    it('shows an admin every membership, and never an insight', async () => {
      const db = api.actingAs({ userId: adminId });
      expect(await restaurantsIn(db, 'Membership')).toEqual(
        expect.arrayContaining([a.id, b.id]),
      );
      for (const table of INSIGHT_TABLES) {
        expect(await restaurantsIn(db, table)).toEqual([]);
      }
    });

    it('hides the insights from an admin acting for the restaurant too', async () => {
      // actingAs() refuses both, so set them by hand
      await api.$transaction(async (tx) => {
        await tx.$executeRaw`
          SELECT set_config('app.user_id', ${adminId}, true),
                 set_config('app.restaurant_id', ${a.id}, true)`;
        for (const table of INSIGHT_TABLES) {
          expect(await restaurantsIn(tx, table)).toEqual([]);
        }
      });
    });

    it('treats a suspended admin as anyone else', async () => {
      const id = await newUser('SUPER_ADMIN');
      const db = api.actingAs({ userId: id });
      expect(await db.membership.count()).toBeGreaterThan(0);
      await owner.user.update({
        where: { id },
        data: { suspendedAt: new Date() },
      });
      expect(await db.membership.count()).toBe(0);
    });
  });

  describe('pooled connections', () => {
    // More at once than the pool's 10 connections, so every one is used
    const everyConnection = <T>(run: () => Promise<T>) =>
      Promise.all(Array.from({ length: 30 }, run));

    it('forget who was asking, after a commit and after a rollback', async () => {
      const db = api.actingAs({ restaurantId: a.id });
      const seen = await everyConnection(() => db.membership.count());
      expect(new Set(seen)).toEqual(new Set([2]));
      expect(
        new Set(await everyConnection(() => api.membership.count())),
      ).toEqual(new Set([0]));

      await everyConnection(() =>
        expect(
          db.$transaction(async (tx) => {
            expect(await tx.membership.count()).toBe(2);
            throw new Rollback();
          }),
        ).rejects.toBeInstanceOf(Rollback),
      );
      expect(
        new Set(await everyConnection(() => api.membership.count())),
      ).toEqual(new Set([0]));
    });

    it('are waited for when all are busy, not given up on after 2 seconds', async () => {
      const busy = new PrismaService();
      try {
        const held = Promise.all(
          Array.from(
            { length: 10 },
            () => busy.$queryRaw`SELECT 1 FROM pg_sleep(3)`,
          ),
        );
        // Until all 10 connections are taken
        await new Promise((resolve) => setTimeout(resolve, 500));
        const acting = busy.actingAs({ restaurantId: a.id });
        const tenant = busy.forTenant({ restaurantId: a.id });
        expect(
          await Promise.all([
            acting.membership.count(),
            acting.$transaction((tx) => tx.membership.count()),
            tenant.membership.count(),
            tenant.$transaction((tx) => tx.membership.count()),
          ]),
        ).toEqual([2, 2, 2, 2]);
        await held;
      } finally {
        await busy.$disconnect();
      }
    }, 20_000);

    it('keep callers apart at the same time', async () => {
      const read = ({ id }: TestRestaurant) =>
        restaurantsIn(api.actingAs({ restaurantId: id }), 'Membership');
      const seen = await Promise.all(
        Array.from({ length: 30 }, (_, i) => read(i % 2 ? a : b)),
      );
      expect(seen).toEqual(
        Array.from({ length: 30 }, (_, i) => [(i % 2 ? a : b).id]),
      );
    });
  });

  describe('the tenant client', () => {
    it('acts for its restaurant, alone and in a transaction', async () => {
      const db = api.forTenant({ restaurantId: a.id });
      expect(await db.branchInsight.count()).toBe(1);
      expect(
        await db.$transaction(async (tx) => [
          await tx.branchInsight.count(),
          await tx.membership.count(),
          // Still scoped: branches are public, so only the client keeps B out
          await tx.branch.count(),
        ]),
      ).toEqual([1, 2, 2]);
    });

    it('still refuses raw SQL inside a transaction', async () => {
      const db = api.forTenant({ restaurantId: a.id });
      await expect(
        db.$transaction((tx) => tx.$queryRaw`SELECT 1`),
      ).rejects.toBeInstanceOf(TenantScopeError);
    });

    it('lets a job write insights', async () => {
      const db = api.forTenant({ restaurantId: a.id });
      const { id } = await db.branchInsight.create({
        data: insight({ restaurantId: a.id, branchId: a.branchId }, '02'),
      });
      await db.branchInsight.delete({ where: { id } });
      expect(await owner.branchInsight.count({ where: { id } })).toBe(0);
    });

    it('shows an admin the staff of the restaurant they edit, not its insights', async () => {
      const db = api.forTenant(adminScope(adminId, a.id));
      expect(await db.membership.count()).toBe(2);
      expect(await db.branchInsight.count()).toBe(0);
      expect(await db.reviewMention.count()).toBe(0);
      expect(await db.reviewEmbedding.count()).toBe(0);
    });

    // The client itself: portal-reviews.e2e-spec.ts tests the reply endpoints
    it('keeps A’s staff from replying to B’s reviews', async () => {
      for (const branchId of [null, a.branchId]) {
        const db = api.forTenant({ restaurantId: a.id, branchId });
        await expect(
          db.reviewReply.create({
            data: { reviewId: b.reviewId, restaurantId: a.id, body: 'Hi' },
          }),
        ).rejects.toThrow();
        await expect(
          db.reviewReply.create({
            data: { reviewId: b.reviewId, restaurantId: b.id, body: 'Hi' },
          }),
        ).rejects.toBeInstanceOf(TenantScopeError);
      }
      expect(
        await owner.reviewReply.count({ where: { reviewId: b.reviewId } }),
      ).toBe(0);
    });
  });

  describe('vector search', () => {
    it('scoped to A never returns B’s reviews', async () => {
      const search = app.get(VectorSearchService);
      const find = (ids?: string[]) =>
        search.search({ kind: 'restaurant', restaurantId: a.id }, vector, {
          limit: 100,
          ids,
        });
      expect((await find()).map(({ id }) => id)).toEqual([a.reviewId]);
      expect(await find([b.reviewId])).toEqual([]);
    });

    it('finds only A’s even if the SQL forgets the restaurant', async () => {
      const rows = await api.actingAs({ restaurantId: a.id }).$queryRaw`
        SELECT "reviewId" FROM "ReviewEmbedding"
        WHERE "model" = 'text-embedding-3-small'
        ORDER BY "embedding" <=> ${toVectorLiteral(vector)}::vector LIMIT 100`;
      expect(rows).toEqual([{ reviewId: a.reviewId }]);
    });
  });

  // Each of these reads or deletes rows its caller can't see. If row-level
  // security hid them, the rule would stop working without an error.
  describe('rules that depend on hidden rows', () => {
    it('refuse a manager of another restaurant, who keeps one membership', async () => {
      const response = await http()
        .post('/portal/staff')
        .set('Cookie', await cookieFor(a.ownerId))
        .send({
          email: (
            await owner.user.findUniqueOrThrow({ where: { id: b.managerId } })
          ).email,
          branchId: a.branchId,
        })
        .expect(409);
      expect(response.body).toMatchObject({ message: WORKS_ELSEWHERE });
      expect(
        await owner.membership.findMany({ where: { userId: b.managerId } }),
      ).toMatchObject([{ restaurantId: b.id }]);
    });

    it.each([
      ['the owner', () => a.ownerId, () => '/portal', BRANCH_HAS_MANAGER],
      [
        'an admin',
        () => adminId,
        () => `/admin/restaurants/${a.id}`,
        BRANCH_HAS_MANAGER_ADMIN,
      ],
    ])(
      'refuse %s archiving a branch that has a manager',
      async (_name, userId, base, message) => {
        const response = await http()
          .post(`${base()}/branches/${a.branchId}/archive`)
          .set('Cookie', await cookieFor(userId()))
          .expect(409);
        expect(response.body).toMatchObject({ message });
        const branch = await owner.branch.findUniqueOrThrow({
          where: { id: a.branchId },
        });
        expect(branch.archivedAt).toBeNull();
      },
    );

    it('refuse an admin suspended while their archive request waits', async () => {
      const id = await newUser('SUPER_ADMIN');
      const cookie = await cookieFor(id);
      const { archiving } = await owner.$transaction(async (tx) => {
        const [{ pid }] = await tx.$queryRaw<
          [{ pid: number }]
        >`SELECT pg_backend_pid() AS pid FROM "Restaurant" WHERE "id" = ${a.id} FOR UPDATE`;
        const archiving = http()
          .post(`/admin/restaurants/${a.id}/branches/${a.branchId}/archive`)
          .set('Cookie', cookie)
          .then((response) => response);

        // Until the request waits for the restaurant
        let waiting = false;
        for (let tries = 0; !waiting && tries < 60; tries++) {
          await new Promise((resolve) => setTimeout(resolve, 50));
          const [{ count }] = await owner.$queryRaw<
            [{ count: number }]
          >`SELECT count(*)::int AS count FROM pg_stat_activity WHERE ${pid}::int = ANY(pg_blocking_pids(pid))`;
          waiting = count > 0;
        }
        expect(waiting).toBe(true);
        await owner.user.update({
          where: { id },
          data: { suspendedAt: new Date() },
        });
        // In an object: returned as it is, it would be awaited before the commit
        return { archiving };
      });

      const response = await archiving;
      expect(response.status).toBe(403);
      expect(response.body).toMatchObject({ message: NO_LONGER_ADMIN });
      const branch = await owner.branch.findUniqueOrThrow({
        where: { id: a.branchId },
      });
      expect(branch.archivedAt).toBeNull();
    });

    it('refuse a review of one’s own restaurant', async () => {
      await http()
        .post(`/branches/${a.branchId}/reviews`)
        .set('Cookie', await cookieFor(a.managerId))
        .send({ rating: 5, body: 'The best' })
        .expect(403);
    });

    it('refuse to make a manager an admin', async () => {
      await http()
        .put(`/admin/users/${a.managerId}/role`)
        .set('Cookie', await cookieFor(adminId))
        .send({ role: 'SUPER_ADMIN' })
        .expect(409);
    });

    it('delete a person’s membership with their account', async () => {
      const userId = await newUser();
      await owner.membership.create({
        data: {
          userId,
          restaurantId: a.id,
          branchId: a.otherBranchId,
          role: 'MANAGER',
        },
      });
      // Nobody set: the cascade runs as the table's owner
      await api.user.delete({ where: { id: userId } });
      expect(await owner.membership.count({ where: { userId } })).toBe(0);
    });
  });

  describe('branches of others', () => {
    // Branches are public, so the tenant client keeps these apart, not Postgres
    it('answer 404 to A’s owner on B’s, and to a manager on another of their own', async () => {
      const { version } = await app
        .get(PortalBranchesService)
        .get({ restaurantId: b.id, role: 'OWNER' }, b.branchId);
      const area = await owner.area.findFirstOrThrow();
      const body = {
        name: 'Taken over',
        address: null,
        phone: null,
        mapUrl: null,
        avgPricePerPerson: null,
        areaSlug: area.slug,
        openingHours: [],
        tagSlugs: [],
        version,
      };
      for (const [userId, branchId] of [
        [a.ownerId, b.branchId],
        [a.managerId, a.otherBranchId],
      ] as const) {
        const cookie = await cookieFor(userId);
        await http()
          .put(`/portal/branches/${branchId}`)
          .set('Cookie', cookie)
          .send(body)
          .expect(404);
        await http()
          .get(`/portal/branches/${branchId}`)
          .set('Cookie', cookie)
          .expect(404);
      }
      expect(await owner.branch.count({ where: { name: 'Taken over' } })).toBe(
        0,
      );
    });
  });
});
