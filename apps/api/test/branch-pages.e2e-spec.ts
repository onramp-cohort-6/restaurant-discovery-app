import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import {
  branchResponseSchema,
  branchReviewListQuerySchema,
  branchReviewListResponseSchema,
  branchSearchQuerySchema,
  restaurantResponseSchema,
} from '@repo/contracts';
import { AppModule } from './../src/app.module';
import { setupApp } from './../src/app.setup';
import { BranchesService } from './../src/branches/branches.service';
import { PrismaService } from './../src/database/prisma.service';

// Runs on the seed (`npm run db:seed`). Cedar & Thyme is claimed and has two
// branches: Achrafieh (one review hidden by an admin) and Hamra (one review
// deleted by its author). December in Beirut is UTC+2.
const SUN_0100 = new Date('2026-12-12T23:00:00Z');
const MON_1300 = new Date('2026-12-14T11:00:00Z');
const MON_1600 = new Date('2026-12-14T14:00:00Z');
const THU_0100 = new Date('2026-12-16T23:00:00Z');
const MISSING_ID = '00000000-0000-4000-8000-000000000000';

describe('Branch and restaurant pages (e2e)', () => {
  let app: INestApplication<App>;
  let branches: BranchesService;
  let seedIds: Map<string, { id: string; restaurantId: string }>;

  const seeded = (key: string) => {
    const ids = seedIds.get(key);
    if (!ids) throw new Error(`Seed branch ${key} is missing`);
    return ids;
  };

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    setupApp(app);
    await app.init();
    branches = app.get(BranchesService);

    const rows = await app.get(PrismaService).branch.findMany({
      where: { externalSource: 'seed' },
      select: { id: true, restaurantId: true, externalId: true },
    });
    seedIds = new Map(rows.map((row) => [row.externalId ?? '', row]));
  });

  afterAll(async () => {
    await app.close();
  });

  describe('GET /branches/:id', () => {
    it('is public and matches the contract', async () => {
      const response = await request(app.getHttpServer())
        .get(`/branches/${seeded('cedar-hamra').id}`)
        .expect(200);
      const body = branchResponseSchema.parse(response.body);
      expect(body.name).toBe('Cedar & Thyme Hamra');
      expect(body.restaurant).toMatchObject({
        name: 'Cedar & Thyme',
        branchCount: 2,
      });
      expect(body.openingHours.length).toBeGreaterThan(0);
    });

    it('answers 400 for an ID that is not a UUID', () => {
      return request(app.getHttpServer()).get('/branches/nope').expect(400);
    });

    it('answers 404 for an unknown branch', () => {
      return request(app.getHttpServer())
        .get(`/branches/${MISSING_ID}`)
        .expect(404);
    });

    it.each([
      ['Sunday 01:00', SUN_0100],
      ['Monday 13:00', MON_1300],
      ['Monday 16:00', MON_1600],
      ['Thursday 01:00', THU_0100],
    ])('agrees with browse on "open until" on %s', async (_label, now) => {
      const results = await branches.search(
        branchSearchQuerySchema.parse({}),
        now,
      );
      for (const card of results.items) {
        const page = await branches.findOne(card.id, now);
        expect([card.name, page.openUntil]).toEqual([
          card.name,
          card.openUntil,
        ]);
      }
    });
  });

  describe('GET /branches/:id/reviews', () => {
    const list = (key: string, input = {}) =>
      branches.listReviews(
        seeded(key).id,
        branchReviewListQuerySchema.parse(input),
      );

    it('is public and matches the contract', async () => {
      const response = await request(app.getHttpServer())
        .get(`/branches/${seeded('sole-gemmayzeh').id}/reviews?sort=highest`)
        .expect(200);
      const body = branchReviewListResponseSchema.parse(response.body);
      expect(body.items.length).toBeGreaterThan(0);
    });

    it('leaves out hidden and deleted reviews', async () => {
      const achrafieh = await list('cedar-achrafieh');
      const hamra = await list('cedar-hamra');
      const bodies = [...achrafieh.items, ...hamra.items].map((r) => r.body);
      expect(bodies).not.toContain('Visit my site for cheap deals!!!');
      expect(bodies).not.toContain('Fine for a quick lunch.');
    });

    it("counts the same reviews as each branch's rating", async () => {
      for (const key of seedIds.keys()) {
        const [reviews, page] = await Promise.all([
          list(key),
          branches.findOne(seeded(key).id),
        ]);
        expect([key, reviews.total]).toEqual([key, page.ratingCount]);
      }
    });

    it('sorts by rating, either way', async () => {
      const ratings = async (sort: string) =>
        (await list('sole-gemmayzeh', { sort })).items.map((r) => r.rating);
      const highest = await ratings('highest');
      expect(highest).toEqual([...highest].sort((a, b) => b - a));
      expect(await ratings('lowest')).toEqual([...highest].reverse());
    });

    it('shows diners as first name and initial', async () => {
      const { items } = await list('sole-gemmayzeh');
      for (const review of items) {
        expect(review.authorName).toMatch(/^\S+( [A-Z]\.)?$/);
      }
    });

    it('answers 400 for a bad sort and 404 for an unknown branch', async () => {
      const server = app.getHttpServer();
      await request(server)
        .get(`/branches/${seeded('sole-gemmayzeh').id}/reviews?sort=best`)
        .expect(400);
      await request(server).get(`/branches/${MISSING_ID}/reviews`).expect(404);
    });
  });

  describe('GET /restaurants/:id', () => {
    it('lists every branch of the restaurant', async () => {
      const response = await request(app.getHttpServer())
        .get(`/restaurants/${seeded('cedar-hamra').restaurantId}`)
        .expect(200);
      const body = restaurantResponseSchema.parse(response.body);
      expect(body).toMatchObject({ name: 'Cedar & Thyme', claimed: true });
      expect(body.branches.map((branch) => branch.name)).toEqual([
        'Cedar & Thyme Achrafieh',
        'Cedar & Thyme Hamra',
      ]);
    });

    it('marks an unclaimed restaurant', async () => {
      const response = await request(app.getHttpServer())
        .get(`/restaurants/${seeded('sakura-mar-mikhael').restaurantId}`)
        .expect(200);
      expect(restaurantResponseSchema.parse(response.body).claimed).toBe(false);
    });

    it('answers 400 for a bad ID and 404 for an unknown restaurant', async () => {
      const server = app.getHttpServer();
      await request(server).get('/restaurants/nope').expect(400);
      await request(server).get(`/restaurants/${MISSING_ID}`).expect(404);
    });
  });
});
