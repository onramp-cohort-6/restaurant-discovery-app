import { randomUUID } from 'node:crypto';
import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import type {
  AdminClaimListResponse,
  AdminClaimResponse,
  ClaimDocumentUrlResponse,
  ClaimListResponse,
  ClaimResponse,
} from '@repo/contracts';
// The owner's connection: test data isn't held back by row-level security
import { prisma } from '@repo/db';
import { AppModule } from './../src/app.module';
import { setupApp } from './../src/app.setup';
import { SESSION_COOKIE_NAME } from './../src/auth/session.constants';
import { SessionService } from './../src/auth/session.service';
import { StorageService } from './../src/storage/storage.service';

// Needs Postgres, Redis and RustFS, and the seed's cuisines. Creates its own
// users and restaurants, and deletes them at the end.
describe('Claims (e2e)', () => {
  let app: INestApplication<App>;
  const userIds: string[] = [];
  const restaurantIds: string[] = [];
  const pdf = Buffer.from('%PDF-1.4 registration');

  async function signIn(role: 'MEMBER' | 'SUPER_ADMIN' = 'MEMBER') {
    const user = await prisma.user.create({
      data: {
        email: `claims-${randomUUID()}@example.com`,
        firstName: 'Claims',
        lastName: 'Test',
        role,
      },
    });
    userIds.push(user.id);
    const session = await app.get(SessionService).createSession(user.id);
    return { id: user.id, cookie: `${SESSION_COOKIE_NAME}=${session}` };
  }

  async function createRestaurant() {
    const cuisine = await prisma.cuisine.findFirstOrThrow();
    const restaurant = await prisma.restaurant.create({
      data: { name: `Claims test ${randomUUID()}`, cuisineId: cuisine.id },
    });
    restaurantIds.push(restaurant.id);
    return restaurant;
  }

  const submit = (cookie: string, restaurantId: string, body = pdf) =>
    request(app.getHttpServer())
      .post('/claims')
      .set('Cookie', cookie)
      .field('restaurantId', restaurantId)
      .field('businessName', 'Bella Roma SARL')
      .field('registrationNumber', 'CR-2026-1')
      .field('contactPhone', '+961 1 234 567')
      .attach('documents', body, 'registration.pdf');

  // A claim as its caller last saw it
  type Seen = Pick<ClaimResponse, 'id' | 'updatedAt'>;
  const version = (claim: Seen) => String(claim.updatedAt);

  const decide = (
    cookie: string,
    claim: Seen,
    action: 'approve' | 'reject' | 'request-info',
    reason = 'Send the certificate',
  ) =>
    request(app.getHttpServer())
      .post(`/admin/claims/${claim.id}/${action}`)
      .set('Cookie', cookie)
      .send({
        updatedAt: version(claim),
        ...(action === 'approve' ? {} : { reason }),
      });

  const addDocuments = (cookie: string, claim: Seen, name = 'more.pdf') =>
    request(app.getHttpServer())
      .post(`/claims/${claim.id}/documents`)
      .set('Cookie', cookie)
      .field('updatedAt', version(claim))
      .attach('documents', pdf, name);

  const CHANGED =
    'This claim changed since you opened it. Refresh and check again.';
  const messageOf = (response: request.Response) =>
    (response.body as { message: string }).message;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleFixture.createNestApplication();
    setupApp(app);
    await app.init();
  });

  afterAll(async () => {
    const documents = await prisma.claimDocument.findMany({
      where: { claim: { restaurantId: { in: restaurantIds } } },
      select: { path: true },
    });
    const storage = app.get(StorageService);
    await Promise.all(documents.map(({ path }) => storage.deleteObject(path)));
    await prisma.restaurant.deleteMany({
      where: { id: { in: restaurantIds } },
    });
    await Promise.all(
      userIds.map((id) => app.get(SessionService).deleteAllUserSessions(id)),
    );
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await app.close();
    await prisma.$disconnect();
  });

  it('goes from a claim, to more proof, to an owner', async () => {
    const [diner, rival, admin, restaurant] = await Promise.all([
      signIn(),
      signIn(),
      signIn('SUPER_ADMIN'),
      createRestaurant(),
    ]);

    const created = (await submit(diner.cookie, restaurant.id).expect(201))
      .body as ClaimResponse;
    expect(created).toMatchObject({
      status: 'PENDING',
      documents: [
        { originalName: 'registration.pdf', mimeType: 'application/pdf' },
      ],
    });
    expect(JSON.stringify(created)).not.toContain('claims/');
    const rivalClaim = (await submit(rival.cookie, restaurant.id).expect(201))
      .body as ClaimResponse;

    const asked = (
      await decide(admin.cookie, created, 'request-info').expect(200)
    ).body as AdminClaimResponse;
    expect(asked).toMatchObject({ status: 'NEEDS_INFO', competingClaims: 1 });

    // Nobody else can add to the claim
    await addDocuments(rival.cookie, asked, 'other.pdf').expect(404);
    const answered = (
      await addDocuments(diner.cookie, asked, 'شهادة.pdf').expect(201)
    ).body as ClaimResponse;
    expect(answered.status).toBe('PENDING');
    expect(answered.documents.map((d) => d.originalName)).toEqual([
      'registration.pdf',
      'شهادة.pdf',
    ]);

    const { url } = (
      await request(app.getHttpServer())
        .get(
          `/admin/claims/${created.id}/documents/${answered.documents[0]?.id}/download-url`,
        )
        .set('Cookie', admin.cookie)
        .expect(200)
    ).body as ClaimDocumentUrlResponse;
    const download = await fetch(url);
    expect(Buffer.from(await download.arrayBuffer()).equals(pdf)).toBe(true);

    await decide(admin.cookie, answered, 'approve').expect(200);
    expect(
      await prisma.membership.findMany({
        where: { restaurantId: restaurant.id },
        select: { userId: true, role: true, branchId: true },
      }),
    ).toEqual([{ userId: diner.id, role: 'OWNER', branchId: null }]);

    const rivalClaims = (
      await request(app.getHttpServer())
        .get('/claims/mine')
        .set('Cookie', rival.cookie)
        .expect(200)
    ).body as ClaimListResponse;
    expect(rivalClaims.items).toMatchObject([
      {
        id: rivalClaim.id,
        status: 'REJECTED',
        decisionReason: 'Another claim for this restaurant was approved.',
      },
    ]);

    // No claim on a claimed restaurant, and none from its new owner
    await submit(rival.cookie, restaurant.id).expect(409);
    const other = await createRestaurant();
    await submit(diner.cookie, other.id).expect(403);
  });

  it('lets only one of two racing approvals win', async () => {
    const [a, b, admin, restaurant] = await Promise.all([
      signIn(),
      signIn(),
      signIn('SUPER_ADMIN'),
      createRestaurant(),
    ]);
    const claims = await Promise.all(
      [a, b].map(
        async ({ cookie }) =>
          (await submit(cookie, restaurant.id).expect(201))
            .body as ClaimResponse,
      ),
    );

    const results = await Promise.all(
      claims.map((claim) => decide(admin.cookie, claim, 'approve')),
    );

    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(
      await prisma.membership.count({
        where: { restaurantId: restaurant.id },
      }),
    ).toBe(1);
    const statuses = await prisma.claim.findMany({
      where: { restaurantId: restaurant.id },
      select: { status: true },
    });
    expect(statuses.map((c) => c.status).sort()).toEqual([
      'APPROVED',
      'REJECTED',
    ]);
  });

  it('never leaves an open claim on a restaurant approved meanwhile', async () => {
    const [a, b, admin, restaurant] = await Promise.all([
      signIn(),
      signIn(),
      signIn('SUPER_ADMIN'),
      createRestaurant(),
    ]);
    const claim = (await submit(a.cookie, restaurant.id).expect(201))
      .body as ClaimResponse;

    const [approval, late] = await Promise.all([
      decide(admin.cookie, claim, 'approve'),
      submit(b.cookie, restaurant.id),
    ]);

    expect(approval.status).toBe(200);
    expect([201, 409]).toContain(late.status);
    expect(
      await prisma.claim.count({
        where: {
          restaurantId: restaurant.id,
          status: { in: ['PENDING', 'NEEDS_INFO'] },
        },
      }),
    ).toBe(0);
  });

  it('allows one open claim per account, even for simultaneous requests', async () => {
    const [diner, first, second] = await Promise.all([
      signIn(),
      createRestaurant(),
      createRestaurant(),
    ]);

    const results = await Promise.all(
      [first, second].map((r) => submit(diner.cookie, r.id)),
    );

    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(await prisma.claim.count({ where: { claimantId: diner.id } })).toBe(
      1,
    );
  });

  it('refuses a claim whose sender became an owner during the upload', async () => {
    const [diner, admin, first, second] = await Promise.all([
      signIn(),
      signIn('SUPER_ADMIN'),
      createRestaurant(),
      createRestaurant(),
    ]);
    // While the second claim uploads, the first is sent and approved
    const storage = app.get(StorageService);
    const spy = jest
      .spyOn(storage, 'upload')
      .mockImplementationOnce(async (...args) => {
        const claim = (await submit(diner.cookie, first.id).expect(201))
          .body as ClaimResponse;
        await decide(admin.cookie, claim, 'approve').expect(200);
        return storage.upload(...args); // The real one again
      });

    try {
      await submit(diner.cookie, second.id).expect(403);
    } finally {
      spy.mockRestore();
    }
    expect(
      await prisma.claim.count({ where: { restaurantId: second.id } }),
    ).toBe(0);
  });

  it('survives approving one claim while the same person sends another', async () => {
    const [diner, admin, first, second] = await Promise.all([
      signIn(),
      signIn('SUPER_ADMIN'),
      createRestaurant(),
      createRestaurant(),
    ]);
    const claim = (await submit(diner.cookie, first.id).expect(201))
      .body as ClaimResponse;

    const [approval, late] = await Promise.all([
      decide(admin.cookie, claim, 'approve'),
      submit(diner.cookie, second.id),
    ]);

    expect(approval.status).toBe(200);
    expect([403, 409]).toContain(late.status);
  });

  it('allows a new claim after a rejection, which shows its reason', async () => {
    const [diner, admin, restaurant] = await Promise.all([
      signIn(),
      signIn('SUPER_ADMIN'),
      createRestaurant(),
    ]);
    const claim = (await submit(diner.cookie, restaurant.id).expect(201))
      .body as ClaimResponse;
    await decide(admin.cookie, claim, 'reject', 'Wrong business').expect(200);
    await decide(admin.cookie, claim, 'approve').expect(409);
    expect(
      await prisma.restaurant.findUnique({ where: { id: restaurant.id } }),
    ).toMatchObject({ claimedAt: null });

    await submit(diner.cookie, restaurant.id).expect(201);
    const mine = (
      await request(app.getHttpServer())
        .get('/claims/mine')
        .set('Cookie', diner.cookie)
        .expect(200)
    ).body as ClaimListResponse;
    expect(mine.items).toMatchObject([
      { status: 'PENDING' },
      { status: 'REJECTED', decisionReason: 'Wrong business' },
    ]);
  });

  it('refuses a decision made on a claim that changed since the admin opened it', async () => {
    const [diner, admin, restaurant] = await Promise.all([
      signIn(),
      signIn('SUPER_ADMIN'),
      createRestaurant(),
    ]);
    const created = (await submit(diner.cookie, restaurant.id).expect(201))
      .body as ClaimResponse;
    const asked = (
      await decide(admin.cookie, created, 'request-info').expect(200)
    ).body as AdminClaimResponse;

    // The admin's page still shows `asked` when the claimant answers
    const answered = (await addDocuments(diner.cookie, asked).expect(201))
      .body as ClaimResponse;
    for (const action of ['approve', 'reject', 'request-info'] as const) {
      const stale = await decide(admin.cookie, asked, action).expect(409);
      expect(messageOf(stale)).toBe(CHANGED);
    }
    expect(
      await prisma.claim.findUnique({ where: { id: created.id } }),
    ).toMatchObject({
      status: 'PENDING',
      decisionReason: asked.decisionReason,
    });
    expect(
      await prisma.membership.count({ where: { restaurantId: restaurant.id } }),
    ).toBe(0);

    // A decision needs the version; after a refresh it goes through
    await request(app.getHttpServer())
      .post(`/admin/claims/${created.id}/approve`)
      .set('Cookie', admin.cookie)
      .expect(400);
    await decide(admin.cookie, answered, 'approve').expect(200);
  });

  it('refuses documents that answer a request the claimant has not seen', async () => {
    const [diner, admin, restaurant] = await Promise.all([
      signIn(),
      signIn('SUPER_ADMIN'),
      createRestaurant(),
    ]);
    const created = (await submit(diner.cookie, restaurant.id).expect(201))
      .body as ClaimResponse;
    // An old tab still shows the first request for proof
    const firstAsk = (
      await decide(admin.cookie, created, 'request-info').expect(200)
    ).body as AdminClaimResponse;
    const answered = (await addDocuments(diner.cookie, firstAsk).expect(201))
      .body as ClaimResponse;
    await decide(
      admin.cookie,
      answered,
      'request-info',
      'Now the lease',
    ).expect(200);

    const stale = await addDocuments(diner.cookie, firstAsk).expect(409);
    expect(messageOf(stale)).toBe(CHANGED);
    expect(
      await prisma.claimDocument.count({ where: { claimId: created.id } }),
    ).toBe(2);
    await addDocuments(diner.cookie, created).expect(409);
  });

  it('refuses documents when the admin asks for something else during the upload', async () => {
    const [diner, admin, restaurant] = await Promise.all([
      signIn(),
      signIn('SUPER_ADMIN'),
      createRestaurant(),
    ]);
    const created = (await submit(diner.cookie, restaurant.id).expect(201))
      .body as ClaimResponse;
    const firstAsk = (
      await decide(admin.cookie, created, 'request-info').expect(200)
    ).body as AdminClaimResponse;

    // While one tab uploads, another answers and the admin asks again
    const storage = app.get(StorageService);
    const spy = jest
      .spyOn(storage, 'upload')
      .mockImplementationOnce(async (...args) => {
        const answered = (
          await addDocuments(diner.cookie, firstAsk, 'other-tab.pdf').expect(
            201,
          )
        ).body as ClaimResponse;
        await decide(
          admin.cookie,
          answered,
          'request-info',
          'Now the lease',
        ).expect(200);
        return storage.upload(...args); // The real one again
      });

    try {
      const late = await addDocuments(diner.cookie, firstAsk).expect(409);
      expect(messageOf(late)).toBe(CHANGED);
    } finally {
      spy.mockRestore();
    }
    const claim = await prisma.claim.findUniqueOrThrow({
      where: { id: created.id },
      select: { status: true, documents: { select: { originalName: true } } },
    });
    expect(claim.status).toBe('NEEDS_INFO');
    expect(claim.documents.map((d) => d.originalName).sort()).toEqual([
      'other-tab.pdf',
      'registration.pdf',
    ]);
  });

  it('keeps diners out of the admin queue, and admins from claiming', async () => {
    const [diner, admin, restaurant] = await Promise.all([
      signIn(),
      signIn('SUPER_ADMIN'),
      createRestaurant(),
    ]);
    const server = app.getHttpServer();
    await request(server).get('/claims/mine').expect(401);
    await request(server)
      .get('/admin/claims')
      .set('Cookie', diner.cookie)
      .expect(403);
    await submit(admin.cookie, restaurant.id).expect(403);

    const queue = (
      await request(server)
        .get('/admin/claims?status=PENDING')
        .set('Cookie', admin.cookie)
        .expect(200)
    ).body as AdminClaimListResponse;
    expect(queue.items.every((item) => item.status === 'PENDING')).toBe(true);
  });

  it('limits the text sent along with the documents', async () => {
    const [diner, restaurant] = await Promise.all([
      signIn(),
      createRestaurant(),
    ]);
    const extraField = await submit(diner.cookie, restaurant.id)
      .field('extra', 'x')
      .expect(400);
    expect(messageOf(extraField)).toContain('Too many fields');

    const longField = await request(app.getHttpServer())
      .post('/claims')
      .set('Cookie', diner.cookie)
      .field('businessName', 'x'.repeat(3 * 1024))
      .expect(400);
    expect(messageOf(longField)).toContain('Field value too long');

    const claim = (await submit(diner.cookie, restaurant.id).expect(201))
      .body as ClaimResponse;
    const textWithProof = await addDocuments(diner.cookie, claim)
      .field('extra', 'x')
      .expect(400);
    expect(messageOf(textWithProof)).toContain('Too many fields');
  });

  it('refuses a bad file, too many files, and missing details', async () => {
    const [diner, restaurant] = await Promise.all([
      signIn(),
      createRestaurant(),
    ]);
    await submit(diner.cookie, restaurant.id, Buffer.from('<html>')).expect(
      400,
    );
    await submit(diner.cookie, restaurant.id)
      .attach('documents', pdf, '2.pdf')
      .attach('documents', pdf, '3.pdf')
      .attach('documents', pdf, '4.pdf')
      .expect(400);
    await request(app.getHttpServer())
      .post('/claims')
      .set('Cookie', diner.cookie)
      .field('restaurantId', restaurant.id)
      .attach('documents', pdf, 'registration.pdf')
      .expect(400);
    expect(await prisma.claim.count({ where: { claimantId: diner.id } })).toBe(
      0,
    );
  });
});
