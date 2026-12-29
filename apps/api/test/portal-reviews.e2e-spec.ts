import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import {
  REVIEW_REPLY_MAX_LENGTH,
  myReviewListResponseSchema,
  portalContextResponseSchema,
  portalReviewListResponseSchema,
  portalReviewSchema,
  reviewListResponseSchema,
} from '@repo/contracts';
// The owner's connection: test data isn't held back by row-level security
import { prisma, type Prisma } from '@repo/db';
import { AppModule } from './../src/app.module';
import { setupApp } from './../src/app.setup';
import { SESSION_COOKIE_NAME } from './../src/auth/session.constants';
import { SessionService } from './../src/auth/session.service';
import { EmbeddingsProcessor } from './../src/embeddings/embeddings.processor';

// Needs Postgres, Redis and the seed. Creates its own users, restaurants and
// reviews, and deletes them at the end.
interface Account {
  id: string;
  cookie: string;
}

interface TestBranch {
  id: string;
  restaurantId: string;
}

describe('Reviews inbox (e2e)', () => {
  let app: INestApplication<App>;
  const userIds: string[] = [];
  const restaurantIds: string[] = [];

  async function signIn(
    [firstName, lastName] = ['Dana', 'Diner'],
    role: 'MEMBER' | 'SUPER_ADMIN' = 'MEMBER',
  ): Promise<Account> {
    const user = await prisma.user.create({
      data: {
        email: `inbox-${randomUUID()}@example.com`,
        firstName,
        lastName,
        role,
      },
    });
    userIds.push(user.id);
    const session = await app.get(SessionService).createSession(user.id);
    return { id: user.id, cookie: `${SESSION_COOKIE_NAME}=${session}` };
  }

  async function createBranch(
    restaurantId: string,
    name: string,
  ): Promise<TestBranch> {
    const area = await prisma.area.findFirstOrThrow();
    return prisma.branch.create({
      data: { name, restaurantId, areaId: area.id },
      select: { id: true, restaurantId: true },
    });
  }

  // A claimed restaurant: two branches, its owner, and the first one's manager
  async function createRestaurant() {
    const cuisine = await prisma.cuisine.findFirstOrThrow();
    const { id } = await prisma.restaurant.create({
      data: { name: `Inbox test ${randomUUID()}`, cuisineId: cuisine.id },
    });
    restaurantIds.push(id);
    const [hamra, verdun, owner, manager] = await Promise.all([
      createBranch(id, 'Hamra'),
      createBranch(id, 'Verdun'),
      signIn(['Rami', 'Aoun']),
      signIn(['Lina', 'Khoury']),
    ]);
    await prisma.membership.createMany({
      data: [
        { userId: owner.id, restaurantId: id, role: 'OWNER' },
        {
          userId: manager.id,
          restaurantId: id,
          role: 'MANAGER',
          branchId: hamra.id,
        },
      ],
    });
    return { id, hamra, verdun, owner, manager };
  }

  const createReview = (
    { id: branchId, restaurantId }: TestBranch,
    data: Partial<Prisma.ReviewUncheckedCreateInput> = {},
  ) =>
    prisma.review.create({
      data: { branchId, restaurantId, rating: 3, body: 'Fine.', ...data },
    });

  const http = () => request(app.getHttpServer());
  const get = ({ cookie }: Account, path: string) =>
    http().get(path).set('Cookie', cookie);
  const reply = ({ cookie }: Account, reviewId: string, body = 'Thank you!') =>
    http()
      .post(`/portal/reviews/${reviewId}/reply`)
      .set('Cookie', cookie)
      .send({ body });
  // An edit or a delete by someone who saw the reply as it was at `updatedAt`
  const editFrom = (
    { cookie }: Account,
    reviewId: string,
    updatedAt = new Date(),
    body = 'Come back!',
  ) =>
    http()
      .patch(`/portal/reviews/${reviewId}/reply`)
      .set('Cookie', cookie)
      .send({ body, updatedAt });
  const removeFrom = (
    { cookie }: Account,
    reviewId: string,
    updatedAt = new Date(),
  ) =>
    http()
      .delete(`/portal/reviews/${reviewId}/reply`)
      .query({ updatedAt: updatedAt.toISOString() })
      .set('Cookie', cookie);
  // By someone who has just opened it, so only the rules can refuse it
  const edit = (account: Account, reviewId: string, body?: string) => ({
    expect: async (status: number) =>
      editFrom(account, reviewId, await versionOf(reviewId), body).expect(
        status,
      ),
  });
  const remove = (account: Account, reviewId: string) => ({
    expect: async (status: number) =>
      removeFrom(account, reviewId, await versionOf(reviewId)).expect(status),
  });

  const inbox = async (account: Account, query = '') =>
    portalReviewListResponseSchema.parse(
      (await get(account, `/portal/reviews${query}`).expect(200)).body,
    );
  const idsIn = async (account: Account, query = '') =>
    (await inbox(account, query)).items.map(({ id }) => id);
  const waiting = async (account: Account) =>
    portalContextResponseSchema.parse(
      (await get(account, '/portal').expect(200)).body,
    ).needsReplyCount;
  const storedReplies = (reviewId: string) =>
    prisma.reviewReply.findMany({
      where: { reviewId },
      select: {
        body: true,
        authorId: true,
        restaurantId: true,
        updatedAt: true,
      },
    });
  const versionOf = async (reviewId: string) =>
    (await storedReplies(reviewId))[0]?.updatedAt;

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    })
      // No worker: it would share Redis with `npm run dev`
      .overrideProvider(EmbeddingsProcessor)
      .useValue({})
      .compile();
    app = moduleFixture.createNestApplication();
    setupApp(app);
    await app.init();
  });

  afterAll(async () => {
    // Cascades to branches, memberships, reviews and replies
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

  it('goes from replying to editing to deleting, and diners see each step', async () => {
    const [{ hamra, owner, manager }, diner] = await Promise.all([
      createRestaurant(),
      signIn(['Maya', 'Member']),
    ]);
    const review = await createReview(hamra, {
      userId: diner.id,
      rating: 2,
      serviceRating: 1,
      body: 'Slow on Fridays.',
    });

    // The reply on the branch page and in the diner's My reviews
    const shownReplies = async () => {
      const [page, mine] = await Promise.all([
        http().get(`/branches/${hamra.id}/reviews`).expect(200),
        get(diner, '/reviews/mine').expect(200),
      ]);
      return [
        reviewListResponseSchema.parse(page.body).items[0]?.reply,
        myReviewListResponseSchema.parse(mine.body).items[0]?.reply,
      ];
    };

    const before = await inbox(owner);
    expect(before.counts).toEqual({ needsReply: 1, replied: 0 });
    expect(before.items).toEqual([
      {
        id: review.id,
        branch: { id: hamra.id, name: 'Hamra' },
        authorName: 'Maya M.',
        rating: 2,
        foodRating: null,
        serviceRating: 1,
        valueRating: null,
        quietRating: null,
        body: 'Slow on Fridays.',
        createdAt: review.createdAt.toISOString(),
        editedAt: null,
        reply: null,
      },
    ]);
    expect(await waiting(owner)).toBe(1);
    expect(await shownReplies()).toEqual([null, null]);

    const replied = portalReviewSchema.parse(
      (await reply(owner, review.id, '  Sorry about the wait.  ').expect(201))
        .body,
    );
    expect(replied.reply).toMatchObject({
      body: 'Sorry about the wait.',
      authorName: 'Rami',
    });
    expect(await inbox(owner)).toMatchObject({
      items: [],
      total: 0,
      counts: { needsReply: 0, replied: 1 },
    });
    expect((await inbox(owner, '?status=REPLIED')).items).toEqual([replied]);
    expect(await waiting(owner)).toBe(0);
    const { createdAt } = replied.reply!;
    const first = { body: 'Sorry about the wait.', authorName: 'Rami' };
    expect(await shownReplies()).toEqual([
      { ...first, createdAt },
      { ...first, createdAt },
    ]);

    // The manager works on the same branch, and signs what they write
    const edited = portalReviewSchema.parse(
      (await edit(manager, review.id, 'We hired two people.').expect(200)).body,
    );
    const second = { body: 'We hired two people.', authorName: 'Lina' };
    expect(edited.reply).toMatchObject({ ...second, createdAt });
    expect(await shownReplies()).toEqual([
      { ...second, createdAt },
      { ...second, createdAt },
    ]);

    await remove(manager, review.id).expect(204);
    expect(await idsIn(manager)).toEqual([review.id]);
    expect(await shownReplies()).toEqual([null, null]);

    // Gone for a second click too, and free for a new reply
    await remove(manager, review.id).expect(404);
    await edit(manager, review.id).expect(404);
    await reply(owner, review.id).expect(201);
  });

  it('keeps one reply per review when two people answer at once', async () => {
    const { hamra, owner, manager } = await createRestaurant();
    const review = await createReview(hamra);
    const results = await Promise.all([
      reply(owner, review.id, 'From the owner'),
      reply(manager, review.id, 'From the manager'),
    ]);
    expect(results.map(({ status }) => status).sort()).toEqual([201, 409]);
    expect(await storedReplies(review.id)).toHaveLength(1);
    await reply(owner, review.id).expect(409);
  });

  it('refuses an edit that would undo a colleague’s', async () => {
    const { hamra, owner, manager } = await createRestaurant();
    const review = await createReview(hamra);
    await reply(owner, review.id, 'Sorry about the wiat.').expect(201);
    const opened = await versionOf(review.id);

    // Both open it, the manager saves first
    await editFrom(manager, review.id, opened, 'We hired two people.').expect(
      200,
    );
    await editFrom(owner, review.id, opened, 'Sorry about the wait.').expect(
      409,
    );
    expect(await storedReplies(review.id)).toMatchObject([
      { body: 'We hired two people.', authorId: manager.id },
    ]);

    // Having seen the manager's text, the owner can change it
    const latest = await versionOf(review.id);
    const results = await Promise.all(
      ['One', 'Two'].map((text) => editFrom(owner, review.id, latest, text)),
    );
    expect(results.map(({ status }) => status).sort()).toEqual([200, 409]);
  });

  it('refuses to delete a reply a colleague has rewritten', async () => {
    const { hamra, owner, manager } = await createRestaurant();
    const review = await createReview(hamra);
    await reply(owner, review.id, 'Sorry about the wait.').expect(201);
    const opened = await versionOf(review.id);

    // The owner still sees their own text when they delete it
    await edit(manager, review.id, 'We hired two people.').expect(200);
    await removeFrom(owner, review.id, opened).expect(409);
    expect(await storedReplies(review.id)).toMatchObject([
      { body: 'We hired two people.', authorId: manager.id },
    ]);

    // At the same moment, the first one wins and the other one is told
    const latest = await versionOf(review.id);
    const [edited, removed] = await Promise.all([
      editFrom(manager, review.id, latest, 'We hired three.'),
      removeFrom(owner, review.id, latest),
    ]);
    expect([
      [200, 409],
      [404, 204],
    ]).toContainEqual([edited.status, removed.status]);
    expect(await storedReplies(review.id)).toHaveLength(
      edited.status === 200 ? 1 : 0,
    );
  });

  describe('who gets in', () => {
    it('keeps visitors, diners and admins out', async () => {
      const { hamra } = await createRestaurant();
      const review = await createReview(hamra);
      const [diner, admin] = await Promise.all([
        signIn(),
        signIn(['Ada', 'Admin'], 'SUPER_ADMIN'),
      ]);
      const visitor = { id: '', cookie: '' };
      for (const [account, status] of [
        [visitor, 401],
        [diner, 403],
        [admin, 403],
      ] as const) {
        await get(account, '/portal/reviews').expect(status);
        await reply(account, review.id).expect(status);
        await edit(account, review.id).expect(status);
        await remove(account, review.id).expect(status);
      }
      expect(await storedReplies(review.id)).toEqual([]);
    });

    it('keeps a manager to their own branch', async () => {
      const { id, hamra, verdun, owner, manager } = await createRestaurant();
      const [open, waitingElsewhere, answered] = await Promise.all([
        createReview(hamra),
        createReview(verdun),
        createReview(verdun),
      ]);
      await reply(owner, answered.id, 'From the owner').expect(201);

      expect(await inbox(manager)).toMatchObject({
        items: [{ id: open.id }],
        counts: { needsReply: 1, replied: 0 },
      });
      expect(await waiting(manager)).toBe(1);
      expect(await inbox(manager, `?branchId=${verdun.id}`)).toMatchObject({
        items: [],
        counts: { needsReply: 0, replied: 0 },
      });

      await reply(manager, waitingElsewhere.id).expect(404);
      await edit(manager, answered.id).expect(404);
      await remove(manager, answered.id).expect(404);
      expect(await storedReplies(waitingElsewhere.id)).toEqual([]);
      expect(await storedReplies(answered.id)).toMatchObject([
        { body: 'From the owner', authorId: owner.id, restaurantId: id },
      ]);
    });

    it('keeps a restaurant’s staff away from another restaurant', async () => {
      const [a, b] = await Promise.all([
        createRestaurant(),
        createRestaurant(),
      ]);
      const [open, answered] = await Promise.all([
        createReview(b.hamra),
        createReview(b.hamra),
      ]);
      await reply(b.owner, answered.id, 'From B').expect(201);

      for (const staff of [a.owner, a.manager]) {
        for (const query of ['', '?status=REPLIED']) {
          expect(await idsIn(staff, query)).toEqual([]);
        }
        expect(await idsIn(staff, `?branchId=${b.hamra.id}`)).toEqual([]);
        await reply(staff, open.id).expect(404);
        await edit(staff, answered.id).expect(404);
        await remove(staff, answered.id).expect(404);
      }
      expect(await storedReplies(open.id)).toEqual([]);
      expect(await storedReplies(answered.id)).toMatchObject([
        { body: 'From B', authorId: b.owner.id, restaurantId: b.id },
      ]);
    });
  });

  it('leaves out what diners can’t see: deleted, hidden, or an archived branch', async () => {
    const { hamra, verdun, owner } = await createRestaurant();
    const now = new Date();
    const [visible, deleted, hidden, archived] = await Promise.all([
      createReview(hamra),
      createReview(hamra, { deletedAt: now }),
      createReview(hamra),
      createReview(verdun),
    ]);
    // Answered while diners could still see them
    await reply(owner, hidden.id, 'Kept').expect(201);
    await reply(owner, archived.id, 'Kept').expect(201);
    await prisma.review.update({
      where: { id: hidden.id },
      data: { hiddenAt: now },
    });
    await prisma.branch.update({
      where: { id: verdun.id },
      data: { archivedAt: now },
    });

    expect(await inbox(owner)).toMatchObject({
      items: [{ id: visible.id }],
      counts: { needsReply: 1, replied: 0 },
    });
    expect(await waiting(owner)).toBe(1);

    await reply(owner, deleted.id).expect(404);
    for (const { id } of [hidden, archived]) {
      await edit(owner, id).expect(404);
      await remove(owner, id).expect(404);
      expect(await storedReplies(id)).toMatchObject([{ body: 'Kept' }]);
    }

    // Back with its reply once the branch is
    await prisma.branch.update({
      where: { id: verdun.id },
      data: { archivedAt: null },
    });
    expect(await idsIn(owner, '?status=REPLIED')).toEqual([archived.id]);
  });

  it('answers an imported review too, under its listed name', async () => {
    const { hamra, manager } = await createRestaurant();
    const review = await createReview(hamra, {
      source: 'IMPORT',
      authorName: 'Karl M.',
      externalId: randomUUID(),
    });
    const { items } = await inbox(manager);
    expect(items).toMatchObject([{ id: review.id, authorName: 'Karl M.' }]);
    await reply(manager, review.id).expect(201);
  });

  it('lists newest first, a page at a time, for one branch if asked', async () => {
    const { hamra, verdun, owner } = await createRestaurant();
    // An import gives many reviews the same date: none may repeat or go missing
    const sameDay = { createdAt: new Date('2026-12-01T12:00:00Z') };
    const older = await Promise.all(
      Array.from({ length: 11 }, () => createReview(hamra, sameDay)),
    );
    const newest = await createReview(verdun);

    const [first, second, third] = await Promise.all(
      [1, 2, 3].map((page) => inbox(owner, `?page=${page}`)),
    );
    expect(first).toMatchObject({ total: 12, page: 1, pageSize: 10 });
    expect(first?.items[0]?.id).toBe(newest.id);
    const ids = [first, second].flatMap((page) =>
      page!.items.map(({ id }) => id),
    );
    expect(ids).toHaveLength(12);
    expect(new Set(ids)).toEqual(
      new Set([newest, ...older].map(({ id }) => id)),
    );
    expect(third).toMatchObject({ items: [], total: 12 });

    expect(await inbox(owner, `?branchId=${verdun.id}`)).toMatchObject({
      items: [{ id: newest.id }],
      total: 1,
      counts: { needsReply: 1, replied: 0 },
    });
  });

  it('refuses a bad request, and a reply that is empty or too long', async () => {
    const { hamra, owner } = await createRestaurant();
    const review = await createReview(hamra);
    for (const query of ['status=REPORTED', 'branchId=nope', 'page=0']) {
      await get(owner, `/portal/reviews?${query}`).expect(400);
    }
    const tooLong = 'a'.repeat(REVIEW_REPLY_MAX_LENGTH + 1);
    for (const body of ['', '   ', tooLong, 'Hi\0']) {
      await reply(owner, review.id, body).expect(400);
      await edit(owner, review.id, body).expect(400);
    }
    // An edit and a delete name the version they are based on
    const path = `/portal/reviews/${review.id}/reply`;
    await http()
      .patch(path)
      .set('Cookie', owner.cookie)
      .send({ body: 'Hi' })
      .expect(400);
    for (const query of ['', '?updatedAt=yesterday']) {
      await http()
        .delete(path + query)
        .set('Cookie', owner.cookie)
        .expect(400);
    }
    await reply(owner, 'not-an-id').expect(400);
    await reply(owner, randomUUID()).expect(404);
    expect(await storedReplies(review.id)).toEqual([]);

    await reply(owner, review.id, tooLong.slice(1)).expect(201);
  });
});
