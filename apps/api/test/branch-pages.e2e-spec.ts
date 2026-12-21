import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import {
  branchDetailResponseSchema,
  branchSearchQuerySchema,
  restaurantDetailResponseSchema,
  reviewListQuerySchema,
  reviewListResponseSchema,
  type BranchCard,
  type ReviewListQueryInput,
} from '@repo/contracts';
import { AppModule } from './../src/app.module';
import { setupApp } from './../src/app.setup';
import { BranchesService } from './../src/branches/branches.service';
import { RestaurantsService } from './../src/restaurants/restaurants.service';

// Runs on the seed (`npm run db:seed`). Cedar & Thyme and Trattoria Sole are
// claimed and have two branches each; the other restaurants have one.
// December in Beirut is UTC+2.
const SUN_0100 = new Date('2026-12-12T23:00:00Z');
const MON_1300 = new Date('2026-12-14T11:00:00Z');
const MON_1600 = new Date('2026-12-14T14:00:00Z');
const THU_2315 = new Date('2026-12-17T21:15:00Z');

describe('Branch and restaurant pages (e2e)', () => {
  let app: INestApplication<App>;
  let branches: BranchesService;
  let restaurants: RestaurantsService;
  let cards: BranchCard[];

  const cardNamed = (name: string) => {
    const card = cards.find((item) => item.name === name);
    if (!card) throw new Error(`No seeded branch named ${name}`);
    return card;
  };

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    setupApp(app);
    await app.init();
    branches = app.get(BranchesService);
    restaurants = app.get(RestaurantsService);
    cards = (await branches.search(branchSearchQuerySchema.parse({}))).items;
  });

  afterAll(async () => {
    await app.close();
  });

  describe('GET /branches/:id', () => {
    it('is public and matches the contract', async () => {
      const { id } = cardNamed('Cedar & Thyme Achrafieh');
      const response = await request(app.getHttpServer())
        .get(`/branches/${id}`)
        .expect(200);
      const body = branchDetailResponseSchema.parse(response.body);
      expect(body).toMatchObject({
        name: 'Cedar & Thyme Achrafieh',
        restaurant: { name: 'Cedar & Thyme', claimed: true },
        address: 'Sursock Street, Achrafieh',
        area: { name: 'Achrafieh', city: 'Beirut' },
      });
      expect(body.openingHours).toHaveLength(7);
      expect(body.restaurant.branchCount).toBe(2);
    });

    it('lists both periods of a split day', async () => {
      const { id } = cardNamed('Trattoria Sole Gemmayzeh');
      const branch = await branches.findOne(id, MON_1300);
      expect(branch.openingHours.filter((row) => row.dayOfWeek === 1)).toEqual([
        { dayOfWeek: 1, opensAt: 720, closesAt: 930 },
        { dayOfWeek: 1, opensAt: 1140, closesAt: 1410 },
      ]);
      expect(branch.openUntil).toBe(930);
    });

    it('answers 404 for an unknown ID', () => {
      return request(app.getHttpServer())
        .get('/branches/00000000-0000-4000-8000-000000000000')
        .expect(404);
    });

    it('answers 404 for an ID that is not a UUID', () => {
      return request(app.getHttpServer())
        .get('/branches/not-a-branch')
        .expect(404);
    });

    // Postgres text can't hold a null byte: the global NoNullBytePipe
    // answers 400 before the lookup can fail with a 500
    it('answers 400 for a null byte in the ID', () => {
      return request(app.getHttpServer()).get('/branches/%00').expect(400);
    });

    // openUntil() in TypeScript and the SQL in branch-search.query.ts must
    // agree, including past midnight and between lunch and dinner
    it.each([SUN_0100, MON_1300, MON_1600, THU_2315])(
      'agrees with browse on "open now" at %s',
      async (now) => {
        const page = await branches.search(
          branchSearchQuerySchema.parse({}),
          now,
        );
        for (const card of page.items) {
          const branch = await branches.findOne(card.id, now);
          expect([card.name, branch.openUntil]).toEqual([
            card.name,
            card.openUntil,
          ]);
        }
      },
    );
  });

  describe('GET /branches/:id/reviews', () => {
    const reviewsOf = (id: string, input: ReviewListQueryInput = {}) =>
      branches.listReviews(id, reviewListQuerySchema.parse(input));

    it('is public and matches the contract', async () => {
      const { id } = cardNamed('Trattoria Sole Gemmayzeh');
      const response = await request(app.getHttpServer())
        .get(`/branches/${id}/reviews`)
        .expect(200);
      const body = reviewListResponseSchema.parse(response.body);
      expect(body).toMatchObject({ page: 1, pageSize: 10 });
      expect(body.items.length).toBe(body.total);
    });

    it('counts the same reviews as the branch rating', async () => {
      for (const card of cards) {
        const { total, starCounts } = await reviewsOf(card.id);
        const sum = starCounts.reduce((a, b) => a + b, 0);
        const stars = starCounts.reduce((a, b, i) => a + b * (i + 1), 0);
        expect([card.name, total, sum]).toEqual([
          card.name,
          card.ratingCount,
          card.ratingCount,
        ]);
        if (total) {
          // ratingAvg is the star average, rounded to 1 decimal place
          expect(Math.round((stars / total) * 10) / 10).toBe(card.ratingAvg);
        }
      }
    });

    it('sorts by rating, highest or lowest first', async () => {
      const { id } = cardNamed('Trattoria Sole Gemmayzeh');
      const highest = (await reviewsOf(id, { sort: 'highest' })).items.map(
        (review) => review.rating,
      );
      const lowest = (await reviewsOf(id, { sort: 'lowest' })).items.map(
        (review) => review.rating,
      );
      expect(highest).toEqual([...highest].sort((a, b) => b - a));
      expect(lowest).toEqual([...highest].reverse());
    });

    it('counts each diner’s visible reviews', async () => {
      const { items } = await reviewsOf(
        cardNamed('Trattoria Sole Gemmayzeh').id,
      );
      for (const review of items) {
        if (review.authorName === 'Karl M.') {
          expect(review.authorReviewCount).toBeNull(); // Imported
        } else {
          expect(review.authorReviewCount).toBeGreaterThanOrEqual(1);
        }
      }
    });

    it('leaves out hidden and deleted reviews', async () => {
      const achrafieh = await reviewsOf(
        cardNamed('Cedar & Thyme Achrafieh').id,
      );
      expect(achrafieh.items.map((review) => review.body)).not.toContain(
        'Visit my site for cheap deals!!!',
      );
      // The seed's deleted review is on Hamra; its rating count leaves it out
      const hamra = cardNamed('Cedar & Thyme Hamra');
      expect((await reviewsOf(hamra.id)).total).toBe(hamra.ratingCount);
    });

    it('lists newest first by default, with short diner names and imported names', async () => {
      const { items } = await reviewsOf(
        cardNamed('Trattoria Sole Gemmayzeh').id,
      );
      const dates = items.map((review) => new Date(review.createdAt).getTime());
      expect(dates).toEqual([...dates].sort((a, b) => b - a));
      expect(items.map((review) => review.authorName)).toContain('Karl M.');
      for (const review of items) {
        expect(review.authorName).toMatch(/^\S+( \S\.)?$/);
      }
    });

    it('returns an empty page past the end', async () => {
      const result = await reviewsOf(cardNamed('Trattoria Sole Gemmayzeh').id, {
        page: 5,
      });
      expect(result.items).toEqual([]);
      expect(result.total).toBeGreaterThan(0);
    });

    it('answers 404 for an unknown branch and 400 for a bad page', async () => {
      await request(app.getHttpServer())
        .get('/branches/not-a-branch/reviews')
        .expect(404);
      const { id } = cardNamed('Trattoria Sole Gemmayzeh');
      await request(app.getHttpServer())
        .get(`/branches/${id}/reviews?page=0`)
        .expect(400);
      await request(app.getHttpServer())
        .get(`/branches/${id}/reviews?sort=best`)
        .expect(400);
    });

    it('answers 400 for a null byte in the branch ID', () => {
      return request(app.getHttpServer())
        .get('/branches/%00/reviews')
        .expect(400);
    });
  });

  describe('GET /restaurants/:id', () => {
    it('is public and lists the branches as cards', async () => {
      const { restaurant } = cardNamed('Trattoria Sole Verdun');
      const response = await request(app.getHttpServer())
        .get(`/restaurants/${restaurant.id}`)
        .expect(200);
      const body = restaurantDetailResponseSchema.parse(response.body);
      expect(body).toMatchObject({ name: 'Trattoria Sole', claimed: true });
      expect(body.branches[0]?.address).toBe('Gouraud Street, Gemmayzeh');
      expect(body.branches[0]?.area.city).toBe('Beirut');
      expect(body.branches.map((branch) => branch.name)).toEqual([
        'Trattoria Sole Gemmayzeh',
        'Trattoria Sole Verdun',
      ]);
    });

    it('works out open now for each branch', async () => {
      const { restaurant } = cardNamed('Trattoria Sole Verdun');
      const result = await restaurants.findOne(restaurant.id, MON_1600);
      expect(result.branches.map((branch) => branch.openUntil)).toEqual([
        null,
        null,
      ]);
    });

    it('shows an unclaimed restaurant too', async () => {
      const unclaimed = cards.find(
        (card) =>
          !['Cedar & Thyme', 'Trattoria Sole'].includes(card.restaurant.name),
      );
      const result = await restaurants.findOne(unclaimed!.restaurant.id);
      expect(result.claimed).toBe(false);
    });

    it('answers 404 for an unknown ID', () => {
      return request(app.getHttpServer())
        .get('/restaurants/00000000-0000-4000-8000-000000000000')
        .expect(404);
    });

    it('answers 400 for a null byte in the ID', () => {
      return request(app.getHttpServer()).get('/restaurants/%00').expect(400);
    });
  });
});
