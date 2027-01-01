import { randomUUID } from 'crypto';
import {
  Controller,
  Get,
  INestApplication,
  Injectable,
  NotFoundException,
  Param,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { MeResponse } from '@repo/contracts';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { setupApp } from './../src/app.setup';
import { CurrentMembership, TenantRoles } from './../src/auth/decorators';
import type { TenantMembership } from './../src/auth/membership.service';
import { SESSION_COOKIE_NAME } from './../src/auth/session.constants';
import { SessionService } from './../src/auth/session.service';
import {
  PrismaService,
  type TenantPrismaClient,
} from './../src/database/prisma.service';
import { TenantScopeError } from './../src/database/tenant-scope';

// Test-only routes that read through the tenant client, as the owner portal will:
// the controller passes the caller's membership on, the service scopes with it
@Injectable()
class TenantProbeService {
  constructor(private readonly prisma: PrismaService) {}

  async branchIds(membership: TenantMembership) {
    const branches = await this.prisma
      .forTenant(membership)
      .branch.findMany({ select: { id: true } });
    return branches.map((branch) => branch.id).sort();
  }

  async branch(membership: TenantMembership, id: string) {
    const branch = await this.prisma
      .forTenant(membership)
      .branch.findUnique({ where: { id }, select: { id: true } });
    if (!branch) {
      throw new NotFoundException('Branch not found');
    }
    return branch;
  }
}

@Controller('tenant-probe')
class TenantProbeController {
  constructor(private readonly probe: TenantProbeService) {}

  @TenantRoles('OWNER', 'MANAGER')
  @Get('branches')
  branches(@CurrentMembership() membership: TenantMembership) {
    return this.probe.branchIds(membership);
  }

  @TenantRoles('OWNER', 'MANAGER')
  @Get('branches/:id')
  branch(
    @CurrentMembership() membership: TenantMembership,
    @Param('id') id: string,
  ) {
    return this.probe.branch(membership, id);
  }

  @TenantRoles('OWNER')
  @Get('settings')
  settings() {
    return { ok: true };
  }

  @Get('membership')
  membership(@CurrentMembership() membership: TenantMembership) {
    return membership;
  }
}

/** Thrown at the end of a transaction so it rolls back and the seed stays as it is. */
class Rollback extends Error {}

type TenantTransaction = Parameters<
  Parameters<TenantPrismaClient['$transaction']>[0]
>[0];

/** Tries a write and rolls it back: returns Rollback if it went through, else its error. */
const attempt = (
  db: TenantPrismaClient,
  write: (tx: TenantTransaction) => Promise<unknown>,
) =>
  db
    .$transaction(async (tx) => {
      await write(tx);
      throw new Rollback();
    })
    .catch((e: unknown) => e);

// Needs Postgres and Redis with the seed loaded: run `npm run setup` first
describe('Tenant isolation (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let sessions: SessionService;
  const sessionIds: string[] = [];
  let suspendedUserId: string;

  // Seeded rows: Cedar & Thyme (restaurant A) and Trattoria Sole (restaurant B)
  let cedar: { id: string };
  let sole: { id: string };
  let achrafieh: { id: string }; // Cedar & Thyme
  let hamra: { id: string }; // Cedar & Thyme, the manager's branch
  let gemmayzeh: { id: string }; // Trattoria Sole

  // Session cookies
  let ownerCedar: string;
  let managerCedar: string;
  let diner: string;
  let suspended: string;

  const seeded = {
    restaurant: (externalId: string) =>
      prisma.restaurant.findFirstOrThrow({
        where: { externalSource: 'seed', externalId },
        select: { id: true },
      }),
    branch: (externalId: string) =>
      prisma.branch.findFirstOrThrow({
        where: { externalSource: 'seed', externalId },
        select: { id: true },
      }),
  };

  const cookieFor = async (userId: string) => {
    const sessionId = await sessions.createSession(userId);
    sessionIds.push(sessionId);
    return `${SESSION_COOKIE_NAME}=${sessionId}`;
  };

  const signIn = async (email: string) => {
    const user = await prisma.user.findUniqueOrThrow({ where: { email } });
    return cookieFor(user.id);
  };

  const get = (path: string, cookie: string) =>
    request(app.getHttpServer()).get(path).set('Cookie', cookie);

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
      controllers: [TenantProbeController],
      providers: [TenantProbeService],
    }).compile();

    app = moduleFixture.createNestApplication();
    setupApp(app);
    await app.init();
    prisma = app.get(PrismaService);
    sessions = app.get(SessionService);

    [cedar, sole, achrafieh, hamra, gemmayzeh] = await Promise.all([
      seeded.restaurant('cedar-thyme'),
      seeded.restaurant('trattoria-sole'),
      seeded.branch('cedar-achrafieh'),
      seeded.branch('cedar-hamra'),
      seeded.branch('sole-gemmayzeh'),
    ]);

    ownerCedar = await signIn('owner.cedar@example.com');
    managerCedar = await signIn('manager.cedar@example.com');
    diner = await signIn('member@example.com');

    const suspendedUser = await prisma.user.create({
      data: {
        email: `suspended-${randomUUID()}@example.com`,
        firstName: 'Suspended',
        lastName: 'Diner',
      },
    });
    suspendedUserId = suspendedUser.id;
    suspended = await cookieFor(suspendedUserId);
    // After signing in: a suspended account gets no new session
    await prisma.user.update({
      where: { id: suspendedUserId },
      data: { suspendedAt: new Date() },
    });
  });

  afterAll(async () => {
    await Promise.all(sessionIds.map((id) => sessions.deleteSession(id)));
    if (suspendedUserId) {
      await prisma.user.delete({ where: { id: suspendedUserId } });
    }
    await app.close();
  });

  describe('over HTTP', () => {
    it("gives an owner their own restaurant's branches only", async () => {
      const response = await get('/tenant-probe/branches', ownerCedar).expect(
        200,
      );
      expect(response.body).toEqual([achrafieh.id, hamra.id].sort());
    });

    it("answers 404 when an owner asks for another restaurant's branch", () => {
      return get(`/tenant-probe/branches/${gemmayzeh.id}`, ownerCedar).expect(
        404,
      );
    });

    it('keeps a manager to their own branch', async () => {
      const response = await get('/tenant-probe/branches', managerCedar).expect(
        200,
      );
      expect(response.body).toEqual([hamra.id]);
      await get(`/tenant-probe/branches/${achrafieh.id}`, managerCedar).expect(
        404,
      );
    });

    it('refuses a diner on a staff route', () => {
      return get('/tenant-probe/branches', diner).expect(403);
    });

    it("refuses a manager on an owner's route, and lets the owner in", async () => {
      await get('/tenant-probe/settings', managerCedar).expect(403);
      await get('/tenant-probe/settings', ownerCedar).expect(200);
    });

    it('refuses a diner on a route that needs a membership', () => {
      return get('/tenant-probe/membership', diner).expect(403);
    });

    it("gives /auth/me the caller's membership, and null for a diner", async () => {
      const [owner, manager, member] = await Promise.all([
        get('/auth/me', ownerCedar).expect(200),
        get('/auth/me', managerCedar).expect(200),
        get('/auth/me', diner).expect(200),
      ]);
      const cedarAs = (role: string) => ({
        restaurantId: cedar.id,
        restaurantName: 'Cedar & Thyme',
        role,
      });

      // toEqual, not toMatchObject: no branchId or other field leaks out
      expect((owner.body as MeResponse).membership).toEqual(cedarAs('OWNER'));
      expect((manager.body as MeResponse).membership).toEqual(
        cedarAs('MANAGER'),
      );
      expect((member.body as MeResponse).membership).toBeNull();
    });

    it('refuses a suspended account and ends its session', async () => {
      const response = await get('/auth/me', suspended).expect(401);

      expect(response.body).toMatchObject({
        message: 'This account is suspended',
      });
      expect(response.headers['set-cookie']?.[0]).toMatch(
        new RegExp(`^${SESSION_COOKIE_NAME}=;`),
      );

      // A saved copy of the cookie doesn't come back to life with the account
      await prisma.user.update({
        where: { id: suspendedUserId },
        data: { suspendedAt: null },
      });
      await get('/auth/me', suspended).expect(401);
    });
  });

  describe('in the data layer', () => {
    it("reads nothing of another restaurant's", async () => {
      const db = prisma.forTenant({ restaurantId: cedar.id });

      // Trattoria Sole has these rows; Cedar & Thyme's client can't see them
      expect(
        await prisma.review.count({ where: { branchId: gemmayzeh.id } }),
      ).toBeGreaterThan(0);
      expect(
        await db.restaurant.findUnique({ where: { id: sole.id } }),
      ).toBeNull();
      expect(
        await db.branch.findUnique({ where: { id: gemmayzeh.id } }),
      ).toBeNull();
      expect(
        await db.review.findMany({ where: { restaurantId: sole.id } }),
      ).toEqual([]);
      expect(await db.review.count({ where: { branchId: gemmayzeh.id } })).toBe(
        0,
      );
      expect(
        await db.openingHours.findFirst({ where: { branchId: gemmayzeh.id } }),
      ).toBeNull();
      expect(
        await db.membership.findMany({ where: { restaurantId: sole.id } }),
      ).toEqual([]);

      // ...and still sees its own, in a transaction too
      const [reviews, branches] = await db.$transaction(async (tx) => [
        await tx.review.count(),
        await tx.branch.count(),
      ]);
      expect(reviews).toBe(
        await prisma.review.count({ where: { restaurantId: cedar.id } }),
      );
      expect(branches).toBe(2);
    });

    it("changes nothing of another restaurant's", async () => {
      const db = prisma.forTenant({ restaurantId: cedar.id });

      await expect(
        db.$transaction(async (tx) => {
          expect(
            await tx.branch.updateMany({
              where: { id: gemmayzeh.id },
              data: { phone: '+961 1 000000' },
            }),
          ).toEqual({ count: 0 });
          expect(
            await tx.openingHours.deleteMany({
              where: { branchId: gemmayzeh.id },
            }),
          ).toEqual({ count: 0 });
          expect(
            await tx.membership.deleteMany({
              where: { restaurantId: sole.id },
            }),
          ).toEqual({ count: 0 });
          throw new Rollback();
        }),
      ).rejects.toBeInstanceOf(Rollback);

      await expect(
        db.$transaction(async (tx) => {
          await tx.branch.update({
            where: { id: gemmayzeh.id },
            data: { phone: '+961 1 000000' },
          });
          throw new Rollback();
        }),
      ).rejects.toMatchObject({ code: 'P2025' });
    });

    it('refuses to put a row in another restaurant', async () => {
      const db = prisma.forTenant({ restaurantId: cedar.id });
      const addHours = (restaurantId: string) =>
        db
          .$transaction(async (tx) => {
            await tx.openingHours.create({
              data: {
                restaurantId,
                branchId: gemmayzeh.id,
                dayOfWeek: 1,
                opensAt: 600,
                closesAt: 1380,
              },
            });
            throw new Rollback();
          })
          .catch((e: unknown) => e);

      expect(await addHours(sole.id)).toBeInstanceOf(TenantScopeError);
      // With its own restaurantId, the composite foreign key refuses B's branch
      expect(await addHours(cedar.id)).toMatchObject({ code: 'P2003' });
    });

    it("refuses raw SQL, nested writes and tables that aren't the restaurant's data", async () => {
      const db = prisma.forTenant({ restaurantId: cedar.id });
      const soleReview = await prisma.review.findFirstOrThrow({
        where: { restaurantId: sole.id },
      });

      await expect(db.$queryRaw`SELECT 1`).rejects.toBeInstanceOf(
        TenantScopeError,
      );
      await expect(db.user.findMany()).rejects.toBeInstanceOf(TenantScopeError);
      await expect(db.claim.findMany()).rejects.toBeInstanceOf(
        TenantScopeError,
      );
      // This shape would move a reply into Trattoria Sole
      await expect(
        db.reviewReply.update({
          where: { id: randomUUID() },
          data: {
            review: {
              connect: {
                id_restaurantId: { id: soleReview.id, restaurantId: sole.id },
              },
            },
          },
        }),
      ).rejects.toBeInstanceOf(TenantScopeError);
    });

    it('refuses writes the staff may not make', async () => {
      const owner = prisma.forTenant({ restaurantId: cedar.id });
      const manager = prisma.forTenant({
        restaurantId: cedar.id,
        branchId: hamra.id,
      });

      for (const db of [owner, manager]) {
        // Branches are archived, and reviews belong to their authors
        expect(
          await attempt(db, (tx) =>
            tx.branch.delete({ where: { id: hamra.id } }),
          ),
        ).toBeInstanceOf(TenantScopeError);
        expect(
          await attempt(db, (tx) =>
            tx.review.updateMany({ data: { hiddenAt: new Date() } }),
          ),
        ).toBeInstanceOf(TenantScopeError);
      }

      // Only the owner manages the staff
      const touchStaff = (tx: TenantTransaction) =>
        tx.membership.updateMany({ data: { updatedAt: new Date() } });
      expect(await attempt(manager, touchStaff)).toBeInstanceOf(
        TenantScopeError,
      );
      expect(await attempt(owner, touchStaff)).toBeInstanceOf(Rollback);
      expect(await manager.membership.count()).toBe(1);
    });

    it("keeps a manager's client to their branch", async () => {
      const db = prisma.forTenant({
        restaurantId: cedar.id,
        branchId: hamra.id,
      });

      const reviews = await db.review.findMany({ select: { branchId: true } });
      expect(reviews.length).toBeGreaterThan(0);
      expect(reviews.every((review) => review.branchId === hamra.id)).toBe(
        true,
      );
      expect(await db.review.count({ where: { branchId: achrafieh.id } })).toBe(
        0,
      );
      await expect(
        db.branch.create({
          data: { restaurantId: cedar.id, areaId: randomUUID(), name: 'New' },
        }),
      ).rejects.toBeInstanceOf(TenantScopeError);
    });

    describe('replies', () => {
      let hamraReview: { id: string };
      let achrafiehReview: { id: string };

      const replyTo = (review: { id: string }) => ({
        data: {
          reviewId: review.id,
          restaurantId: cedar.id,
          body: 'Thank you!',
        },
      });

      beforeAll(async () => {
        const unanswered = (branchId: string) =>
          prisma.review.findFirstOrThrow({
            where: { branchId, reply: { is: null } },
          });
        [hamraReview, achrafiehReview] = await Promise.all([
          unanswered(hamra.id),
          unanswered(achrafieh.id),
        ]);
      });

      it("lets a manager reply to their own branch's reviews only", async () => {
        const manager = prisma.forTenant({
          restaurantId: cedar.id,
          branchId: hamra.id,
        });

        const toOwnBranch = await attempt(manager, async (tx) => {
          const reply = await tx.reviewReply.create(replyTo(hamraReview));
          expect(await tx.reviewReply.findMany()).toContainEqual(reply);
        });
        expect(toOwnBranch).toBeInstanceOf(Rollback);

        const toOtherBranch = await attempt(manager, (tx) =>
          tx.reviewReply.create(replyTo(achrafiehReview)),
        );
        expect(toOtherBranch).toBeInstanceOf(TenantScopeError);
      });

      it('never moves a reply to another review', async () => {
        for (const branchId of [null, hamra.id]) {
          const db = prisma.forTenant({ restaurantId: cedar.id, branchId });

          const moved = await attempt(db, async (tx) => {
            const { id } = await tx.reviewReply.create(replyTo(hamraReview));
            await tx.reviewReply.update({
              where: { id },
              data: { reviewId: achrafiehReview.id },
            });
          });
          expect(moved).toBeInstanceOf(TenantScopeError);
          expect(moved).toMatchObject({
            message: expect.stringContaining("can't be changed") as string,
          });
        }
      });
    });
  });
});
