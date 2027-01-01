import { randomUUID } from 'node:crypto';
import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import {
  branchDetailResponseSchema,
  myReviewListResponseSchema,
  myReviewSchema,
  reviewEligibilityResponseSchema,
  reviewListResponseSchema,
  type MyReview,
} from '@repo/contracts';
// The owner's connection: test data isn't held back by row-level security
import { prisma } from '@repo/db';
import { AppModule } from './../src/app.module';
import { setupApp } from './../src/app.setup';
import { SESSION_COOKIE_NAME } from './../src/auth/session.constants';
import { SessionService } from './../src/auth/session.service';
import { beirutMonthStart } from './../src/branches/beirut-clock';
import { EmbeddingsProcessor } from './../src/embeddings/embeddings.processor';
import { EmbeddingsService } from './../src/embeddings/embeddings.service';
import { toVectorLiteral } from './../src/embeddings/vector-literal';

// Needs Postgres, Redis and the seed. Creates its own users, restaurants and
// branches, and deletes them at the end. Never calls OpenAI.
const DAY = 24 * 60 * 60 * 1000;

interface Account {
  id: string;
  cookie: string;
}

interface TestBranch {
  id: string;
  restaurantId: string;
}

describe('Reviews (e2e)', () => {
  let app: INestApplication<App>;
  const embeddings = { queueBranch: jest.fn() };
  const userIds: string[] = [];
  const restaurantIds: string[] = [];

  async function signIn(
    role: 'MEMBER' | 'SUPER_ADMIN' = 'MEMBER',
  ): Promise<Account> {
    const user = await prisma.user.create({
      data: {
        email: `reviews-${randomUUID()}@example.com`,
        firstName: 'Reviews',
        lastName: 'Test',
        role,
      },
    });
    userIds.push(user.id);
    const session = await app.get(SessionService).createSession(user.id);
    return { id: user.id, cookie: `${SESSION_COOKIE_NAME}=${session}` };
  }

  async function createBranch(restaurantId?: string): Promise<TestBranch> {
    const [cuisine, area] = await Promise.all([
      prisma.cuisine.findFirstOrThrow(),
      prisma.area.findFirstOrThrow(),
    ]);
    if (!restaurantId) {
      const restaurant = await prisma.restaurant.create({
        data: { name: `Reviews test ${randomUUID()}`, cuisineId: cuisine.id },
      });
      restaurantIds.push(restaurant.id);
      restaurantId = restaurant.id;
    }
    return prisma.branch.create({
      data: { name: 'Downtown', restaurantId, areaId: area.id },
      select: { id: true, restaurantId: true },
    });
  }

  const http = () => request(app.getHttpServer());

  const write = (
    { cookie }: Account,
    branchId: string,
    body: object = { rating: 4, body: 'Good food.' },
  ) =>
    http()
      .post(`/branches/${branchId}/reviews`)
      .set('Cookie', cookie)
      .send(body);

  const edit = ({ cookie }: Account, id: string, body: object) =>
    http().patch(`/reviews/${id}`).set('Cookie', cookie).send(body);

  const remove = ({ cookie }: Account, id: string) =>
    http().delete(`/reviews/${id}`).set('Cookie', cookie);

  const post = async (
    account: Account,
    branchId: string,
    body?: object,
  ): Promise<MyReview> =>
    myReviewSchema.parse(
      (await write(account, branchId, body).expect(201)).body,
    );

  const branchPage = async (id: string) =>
    branchDetailResponseSchema.parse(
      (await http().get(`/branches/${id}`).expect(200)).body,
    );

  const ratingOf = async (id: string) => {
    const { ratingAvg, ratingCount } = await branchPage(id);
    return [ratingAvg, ratingCount];
  };

  const publicTexts = async (id: string) =>
    reviewListResponseSchema
      .parse((await http().get(`/branches/${id}/reviews`).expect(200)).body)
      .items.map((review) => review.body);

  const mine = async ({ cookie }: Account, page = 1) =>
    myReviewListResponseSchema.parse(
      (
        await http()
          .get(`/reviews/mine?page=${page}`)
          .set('Cookie', cookie)
          .expect(200)
      ).body,
    );

  const eligibility = async ({ cookie }: Account, branchId: string) =>
    reviewEligibilityResponseSchema.parse(
      (
        await http()
          .get(`/branches/${branchId}/review-eligibility`)
          .set('Cookie', cookie)
          .expect(200)
      ).body,
    );

  // Moves a review back in time, as if it had been written then
  const backdate = (id: string, ms: number) =>
    prisma.review.update({
      where: { id },
      data: { createdAt: new Date(Date.now() - ms) },
    });

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(EmbeddingsService)
      .useValue(embeddings)
      // No worker: it would share Redis with `npm run dev`
      .overrideProvider(EmbeddingsProcessor)
      .useValue({})
      .compile();
    app = moduleFixture.createNestApplication();
    setupApp(app);
    await app.init();
  });

  beforeEach(() => embeddings.queueBranch.mockReset().mockResolvedValue(null));

  afterAll(async () => {
    // Cascades to branches, memberships, reviews and their AI rows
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

  it('goes from writing to editing to deleting, and the rating follows', async () => {
    const [ana, ben, cem, branch] = await Promise.all([
      signIn(),
      signIn(),
      signIn(),
      createBranch(),
    ]);
    expect(await ratingOf(branch.id)).toEqual([null, 0]);

    const review = await post(ana, branch.id, {
      rating: 5,
      foodRating: 5,
      quietRating: 2,
      body: '  Great carbonara, slow on Fridays.  ',
    });
    expect(review).toMatchObject({
      branch: { ...branch, name: 'Downtown', archived: false },
      rating: 5,
      foodRating: 5,
      serviceRating: null,
      quietRating: 2,
      body: 'Great carbonara, slow on Fridays.',
      hidden: false,
      editedAt: null,
    });
    expect(await ratingOf(branch.id)).toEqual([5, 1]);

    await post(ben, branch.id, { rating: 4, body: 'Nice.' });
    const last = await post(cem, branch.id, { rating: 4, body: 'Fine.' });
    expect(await ratingOf(branch.id)).toEqual([4.3, 3]); // 13 / 3

    // Only what is sent changes; null clears a score
    const edited = myReviewSchema.parse(
      (
        await edit(ana, review.id, {
          rating: 1,
          quietRating: null,
          body: 'It went downhill.',
        }).expect(200)
      ).body,
    );
    expect(edited).toMatchObject({
      rating: 1,
      foodRating: 5,
      quietRating: null,
      body: 'It went downhill.',
      createdAt: review.createdAt,
    });
    expect(edited.editedAt).not.toBeNull();
    expect(await ratingOf(branch.id)).toEqual([3, 3]);
    expect(await publicTexts(branch.id)).toContain('It went downhill.');

    await remove(cem, last.id).expect(204);
    expect(await ratingOf(branch.id)).toEqual([2.5, 2]);
    expect(await publicTexts(branch.id)).not.toContain('Fine.');
    expect((await mine(cem)).items).toEqual([]);

    // Deleted for good, as far as the author can tell
    await remove(cem, last.id).expect(404);
    await edit(cem, last.id, { rating: 5 }).expect(404);
    expect(await ratingOf(branch.id)).toEqual([2.5, 2]);
  });

  it('clears the rating when the last review goes', async () => {
    const [diner, branch] = await Promise.all([signIn(), createBranch()]);
    const review = await post(diner, branch.id);
    await remove(diner, review.id).expect(204);
    expect(await ratingOf(branch.id)).toEqual([null, 0]);
  });

  describe('one review per branch every 7 days', () => {
    it('opens again exactly 7 days later, for that branch only', async () => {
      const [diner, branch] = await Promise.all([signIn(), createBranch()]);
      const sibling = await createBranch(branch.restaurantId);
      const review = await post(diner, branch.id);

      await write(diner, branch.id).expect(409);
      await write(diner, sibling.id).expect(201);

      await backdate(review.id, 7 * DAY - 60_000);
      await write(diner, branch.id).expect(409);
      await backdate(review.id, 7 * DAY);
      await write(diner, branch.id).expect(201);
      expect(await ratingOf(branch.id)).toEqual([4, 2]);
    });

    it('counts deleted and hidden reviews too', async () => {
      const [diner, first, second] = await Promise.all([
        signIn(),
        createBranch(),
        createBranch(),
      ]);
      const deleted = await post(diner, first.id);
      await remove(diner, deleted.id).expect(204);
      await write(diner, first.id).expect(409);

      const hidden = await post(diner, second.id);
      await prisma.review.update({
        where: { id: hidden.id },
        data: { hiddenAt: new Date() },
      });
      await write(diner, second.id).expect(409);
    });

    it('lets one of two simultaneous reviews through', async () => {
      const [diner, branch] = await Promise.all([signIn(), createBranch()]);
      const results = await Promise.all(
        [1, 2, 3].map(() => write(diner, branch.id)),
      );
      expect(results.map((r) => r.status).sort()).toEqual([201, 409, 409]);
      expect(await ratingOf(branch.id)).toEqual([4, 1]);
    });
  });

  it('counts every review when several diners write at once', async () => {
    const branch = await createBranch();
    const diners = await Promise.all([1, 2, 3, 4, 5].map(() => signIn()));
    const results = await Promise.all(
      diners.map((diner, i) =>
        write(diner, branch.id, { rating: i + 1, body: 'Same evening.' }),
      ),
    );
    expect(results.map((r) => r.status)).toEqual([201, 201, 201, 201, 201]);
    expect(await ratingOf(branch.id)).toEqual([3, 5]);
  });

  describe('who can write', () => {
    it('blocks staff from every branch of their own restaurant only', async () => {
      const [owner, manager, branch, elsewhere] = await Promise.all([
        signIn(),
        signIn(),
        createBranch(),
        createBranch(),
      ]);
      const sibling = await createBranch(branch.restaurantId);
      // Written while they were still a diner there
      const before = await post(owner, branch.id);
      await prisma.membership.createMany({
        data: [
          {
            userId: owner.id,
            restaurantId: branch.restaurantId,
            role: 'OWNER',
          },
          {
            userId: manager.id,
            restaurantId: branch.restaurantId,
            role: 'MANAGER',
            branchId: branch.id,
          },
        ],
      });

      for (const staff of [owner, manager]) {
        await write(staff, branch.id).expect(403);
        await write(staff, sibling.id).expect(403);
        expect((await eligibility(staff, sibling.id)).status).toBe(
          'OWN_RESTAURANT',
        );
        await write(staff, elsewhere.id).expect(201);
      }
      await edit(owner, before.id, { rating: 5 }).expect(403);
      await remove(owner, before.id).expect(403);
      expect(await ratingOf(branch.id)).toEqual([4, 1]);
    });

    it('keeps visitors and admins out', async () => {
      const [diner, admin, branch] = await Promise.all([
        signIn(),
        signIn('SUPER_ADMIN'),
        createBranch(),
      ]);
      const { id } = await post(diner, branch.id);
      const visitor = { id: '', cookie: '' };
      for (const [account, status] of [
        [visitor, 401],
        [admin, 403],
      ] as const) {
        await write(account, branch.id).expect(status);
        await edit(account, id, { rating: 1 }).expect(status);
        await remove(account, id).expect(status);
        for (const path of [
          '/reviews/mine',
          `/branches/${branch.id}/review-eligibility`,
        ]) {
          await http().get(path).set('Cookie', account.cookie).expect(status);
        }
      }
      expect(await ratingOf(branch.id)).toEqual([4, 1]);
    });

    it('answers 404 for someone else’s review, and leaves it alone', async () => {
      const [author, other, branch] = await Promise.all([
        signIn(),
        signIn(),
        createBranch(),
      ]);
      const { id } = await post(author, branch.id);
      await edit(other, id, { rating: 1, body: 'Hijacked' }).expect(404);
      await remove(other, id).expect(404);
      expect(await publicTexts(branch.id)).toEqual(['Good food.']);
      expect((await mine(other)).total).toBe(0);
    });
  });

  it('keeps a hidden review from being edited, but not from being deleted', async () => {
    const [diner, branch] = await Promise.all([signIn(), createBranch()]);
    const { id } = await post(diner, branch.id);
    await prisma.review.update({
      where: { id },
      data: { hiddenAt: new Date(), hiddenReason: 'Internal note' },
    });

    await edit(diner, id, { body: 'Something else' }).expect(409);
    const list = await http()
      .get('/reviews/mine')
      .set('Cookie', diner.cookie)
      .expect(200);
    expect(list.body).toMatchObject({
      total: 1,
      items: [{ id, hidden: true }],
    });
    expect(JSON.stringify(list.body)).not.toContain('Internal note');

    await remove(diner, id).expect(204);
    expect((await mine(diner)).total).toBe(0);
  });

  describe('stored AI output', () => {
    const vector = toVectorLiteral(Array<number>(1536).fill(0.5));
    const now = new Date();
    // This month in Beirut, or one before it
    const month = (offset: number) => {
      const start = beirutMonthStart(now);
      start.setUTCMonth(start.getUTCMonth() + offset);
      return start;
    };
    const untouched = {
      summaries: 1,
      vectors: 1,
      insightMonths: [month(0), month(-1)],
    };

    async function addBranchOutput({ id: branchId, restaurantId }: TestBranch) {
      await prisma.reviewSummary.create({
        data: {
          branchId,
          restaurantId,
          headline: 'Quotes the review',
          loved: [],
          watchOut: [],
          summarisedCount: 2,
          totalCount: 2,
          lastReviewAt: now,
          sourceHash: 'hash',
          model: 'test',
          generatedAt: now,
        },
      });
      await prisma.$executeRaw`
        INSERT INTO "BranchEmbedding"
          ("id", "branchId", "restaurantId", "embedding", "sourceHash", "model", "updatedAt")
        VALUES (${randomUUID()}, ${branchId}, ${restaurantId}, ${vector}::vector, 'hash', 'test', now())`;
      await prisma.branchInsight.createMany({
        data: [0, -1].map((offset) => ({
          branchId,
          restaurantId,
          periodStart: month(offset),
          periodEnd: new Date(month(offset + 1).getTime() - DAY),
          summary: 'Quotes the review',
          praise: [],
          complaints: [],
          generatedAt: now,
        })),
      });
    }

    async function addReviewOutput(reviewId: string, branch: TestBranch) {
      const ids = {
        reviewId,
        branchId: branch.id,
        restaurantId: branch.restaurantId,
      };
      await prisma.reviewMention.create({
        data: {
          ...ids,
          aspect: 'FOOD',
          sentiment: 'POSITIVE',
          detail: 'Quotes the review',
          reviewCreatedAt: now,
        },
      });
      await prisma.$executeRaw`
        INSERT INTO "ReviewEmbedding"
          ("id", "reviewId", "branchId", "restaurantId", "embedding", "model", "updatedAt")
        VALUES (${randomUUID()}, ${reviewId}, ${branch.id}, ${branch.restaurantId}, ${vector}::vector, 'test', now())`;
    }

    const branchOutput = async ({ id: branchId }: TestBranch) => ({
      summaries: await prisma.reviewSummary.count({ where: { branchId } }),
      vectors: await prisma.branchEmbedding.count({ where: { branchId } }),
      insightMonths: (
        await prisma.branchInsight.findMany({
          where: { branchId },
          orderBy: { periodStart: 'desc' },
        })
      ).map((insight) => insight.periodStart),
    });

    const reviewOutput = async (reviewId: string) => [
      await prisma.reviewMention.count({ where: { reviewId } }),
      await prisma.reviewEmbedding.count({ where: { reviewId } }),
    ];

    async function setUp() {
      const [author, other, branch] = await Promise.all([
        signIn(),
        signIn(),
        createBranch(),
      ]);
      // Same restaurant: its output must stay
      const sibling = await createBranch(branch.restaurantId);
      const review = await post(author, branch.id);
      const neighbour = await post(other, branch.id);
      await addBranchOutput(branch);
      await addBranchOutput(sibling);
      await addReviewOutput(review.id, branch);
      await addReviewOutput(neighbour.id, branch);
      return { author, branch, sibling, review, neighbour };
    }

    it('leaves it alone for a new review, which nothing quotes yet', async () => {
      const { branch } = await setUp();
      await post(await signIn(), branch.id);
      expect(await branchOutput(branch)).toEqual(untouched);
      expect(embeddings.queueBranch).not.toHaveBeenCalled();
    });

    it('leaves it alone when an edit changes nothing', async () => {
      const { author, branch, review } = await setUp();
      const same = await edit(author, review.id, {
        rating: review.rating,
        foodRating: review.foodRating,
        body: ` ${review.body} `, // Trimmed, so still the same text
      }).expect(200);

      // Not marked as edited either
      expect(myReviewSchema.parse(same.body)).toEqual(review);
      expect(await branchOutput(branch)).toEqual(untouched);
      expect(await reviewOutput(review.id)).toEqual([1, 1]);
      expect(embeddings.queueBranch).not.toHaveBeenCalled();
    });

    it.each(['edited', 'deleted'])(
      'deletes what could quote a review that is %s, and nothing else',
      async (change) => {
        const { author, branch, sibling, review, neighbour } = await setUp();

        if (change === 'edited') {
          await edit(author, review.id, { body: 'New text' }).expect(200);
        } else {
          await remove(author, review.id).expect(204);
        }

        expect(await branchOutput(branch)).toEqual({
          summaries: 0,
          vectors: 0,
          insightMonths: [month(-1)], // Another month can't quote it
        });
        expect(await branchOutput(sibling)).toEqual(untouched);
        // A deleted review's rows stay: readers join VisibleReview
        expect(await reviewOutput(review.id)).toEqual(
          change === 'edited' ? [0, 0] : [1, 1],
        );
        expect(await reviewOutput(neighbour.id)).toEqual([1, 1]);
        expect(embeddings.queueBranch.mock.calls).toEqual([
          [branch.id, branch.restaurantId],
        ]);
      },
    );
  });

  describe('scores on the branch page', () => {
    it('shows a score from the fifth rating, and hides it again below', async () => {
      const branch = await createBranch();
      const diners = await Promise.all([1, 2, 3, 4, 5].map(() => signIn()));
      const reviews: MyReview[] = [];
      for (const [i, diner] of diners.entries()) {
        expect((await branchPage(branch.id)).scores.food).toBeNull();
        reviews.push(
          await post(diner, branch.id, {
            rating: 5,
            foodRating: i === 0 ? 2 : 4,
            // Only four of them rate the service
            serviceRating: i === 0 ? null : 5,
            body: 'Good.',
          }),
        );
      }
      expect((await branchPage(branch.id)).scores).toEqual({
        food: { average: 3.6, count: 5 }, // 18 / 5
        service: null,
        value: null,
        quiet: null,
      });

      await remove(diners[0]!, reviews[0]!.id).expect(204);
      expect((await branchPage(branch.id)).scores.food).toBeNull();
    });

    // Counted again from the rows, so reviews written locally don't matter
    it('shows the scores the seeded reviews support', async () => {
      const branches = await prisma.branch.findMany({
        where: { externalSource: 'seed' },
        select: {
          id: true,
          name: true,
          reviews: {
            where: { deletedAt: null, hiddenAt: null },
            select: {
              foodRating: true,
              serviceRating: true,
              valueRating: true,
              quietRating: true,
            },
          },
        },
      });
      for (const { id, name, reviews } of branches) {
        const { food, service, value, quiet } = (await branchPage(id)).scores;
        const expected = (rating: keyof (typeof reviews)[number]) => {
          const count = reviews.filter((row) => row[rating] !== null).length;
          return count < 5 ? undefined : count;
        };
        expect({
          name,
          counts: [food, service, value, quiet].map((score) => score?.count),
        }).toEqual({
          name,
          counts: [
            expected('foodRating'),
            expected('serviceRating'),
            expected('valueRating'),
            expected('quietRating'),
          ],
        });
      }
    });
  });

  it('tells a diner whether they can review a branch, and until when not', async () => {
    const [diner, branch] = await Promise.all([signIn(), createBranch()]);
    expect(await eligibility(diner, branch.id)).toEqual({
      branch: {
        id: branch.id,
        name: 'Downtown',
        area: { name: expect.any(String) as string },
        address: null,
      },
      status: 'ALLOWED',
      nextReviewAt: null,
      recentReview: null,
    });

    const review = await post(diner, branch.id);
    expect(await eligibility(diner, branch.id)).toMatchObject({
      status: 'TOO_SOON',
      nextReviewAt: new Date(
        new Date(review.createdAt).getTime() + 7 * DAY,
      ).toISOString(),
      recentReview: { id: review.id },
    });

    await remove(diner, review.id).expect(204);
    expect(await eligibility(diner, branch.id)).toMatchObject({
      status: 'TOO_SOON',
      recentReview: null,
    });
  });

  it('lists my reviews newest first, a page at a time', async () => {
    const diner = await signIn();
    const { restaurantId } = await createBranch();
    const written: string[] = [];
    for (let i = 0; i < 11; i++) {
      const branch = await createBranch(restaurantId);
      written.unshift((await post(diner, branch.id)).id);
    }

    const [first, second] = [await mine(diner, 1), await mine(diner, 2)];
    expect(first).toMatchObject({ total: 11, page: 1, pageSize: 10 });
    expect([...first.items, ...second.items].map(({ id }) => id)).toEqual(
      written,
    );
  });

  it('refuses a bad request, an unknown branch and an archived one', async () => {
    const [diner, branch, archived] = await Promise.all([
      signIn(),
      createBranch(),
      createBranch(),
    ]);
    for (const body of [
      {},
      { rating: 5 },
      { rating: 5, body: '   ' },
      { rating: 0, body: 'x' },
      { rating: 6, body: 'x' },
      { rating: '5', body: 'x' },
      { rating: 5, foodRating: 9, body: 'x' },
      { rating: 5, body: 'x'.repeat(2001) },
      { rating: 5, body: 'null\0byte' },
    ]) {
      await write(diner, branch.id, body).expect(400);
    }
    await write(diner, 'not-a-branch').expect(400);
    await write(diner, '%00').expect(400);
    await write(diner, randomUUID()).expect(404);

    const { id } = await post(diner, archived.id);
    await prisma.branch.update({
      where: { id: archived.id },
      data: { archivedAt: new Date() },
    });
    await backdate(id, 8 * DAY);
    await write(diner, archived.id).expect(404);
    // Their own review stays theirs to change
    expect((await mine(diner)).items).toMatchObject([
      { id, branch: { archived: true } },
    ]);
    await edit(diner, id, {}).expect(400);
    await edit(diner, id, { rating: 2 }).expect(200);
    await remove(diner, id).expect(204);
    await remove(diner, 'not-a-review').expect(400);
  });
});
