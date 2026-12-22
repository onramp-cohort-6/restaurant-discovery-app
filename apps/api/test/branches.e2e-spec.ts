import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import {
  branchSearchQuerySchema,
  type BranchSearchQueryInput,
  type BranchSearchResponse,
  type CatalogueOptionsResponse,
} from '@repo/contracts';
import { AppModule } from './../src/app.module';
import { setupApp } from './../src/app.setup';
import { BranchesService } from './../src/branches/branches.service';

// Runs on the seed (`npm run db:seed`): 11 branches in Beirut, none archived.
// Opening hours presets: standard 12:00-23:00; late 18:00-02:00 (Smoke &
// Barrel, Taco Nido); lunchDinner 12:00-15:30 and 19:00-23:30 (Trattoria
// Sole); closedMonday 08:00-22:00 (Sakura Lane, Bedros Grill).
// December in Beirut is UTC+2.
const SUN_0100 = new Date('2026-12-12T23:00:00Z');
const MON_1300 = new Date('2026-12-14T11:00:00Z');
const MON_1600 = new Date('2026-12-14T14:00:00Z');
const THU_0100 = new Date('2026-12-16T23:00:00Z');

describe('Browse and filter (e2e)', () => {
  let app: INestApplication<App>;
  let branches: BranchesService;

  const search = (input: BranchSearchQueryInput, now = MON_1300) =>
    branches.search(branchSearchQuerySchema.parse(input), now);
  const names = async (input: BranchSearchQueryInput, now = MON_1300) =>
    (await search(input, now)).items.map((item) => item.name).sort();

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    setupApp(app);
    await app.init();
    branches = app.get(BranchesService);
  });

  afterAll(async () => {
    await app.close();
  });

  describe('GET /branches', () => {
    it('is public and pages the results', async () => {
      const response = await request(app.getHttpServer())
        .get('/branches')
        .expect(200);
      const body = response.body as BranchSearchResponse;
      expect(body).toMatchObject({ total: 11, page: 1, pageSize: 20 });
      expect(body.items).toHaveLength(11);
    });

    it('reads repeated query parameters as a list', async () => {
      const response = await request(app.getHttpServer())
        .get('/branches?tag=quiet&tag=cozy')
        .expect(200);
      expect((response.body as BranchSearchResponse).total).toBe(4);
    });

    it('answers 400 for a bad filter', () => {
      return request(app.getHttpServer())
        .get('/branches?tag=Not%20A%20Slug')
        .expect(400);
    });

    it('answers 400 for a null byte in the keyword or city', async () => {
      await request(app.getHttpServer()).get('/branches?q=%00').expect(400);
      await request(app.getHttpServer()).get('/branches?city=%00').expect(400);
    });

    it('keeps the total on a page past the end', async () => {
      const result = await search({ page: 2 });
      expect(result).toMatchObject({ total: 11, items: [] });
    });
  });

  describe('filters', () => {
    it('counts each area with the other filters, whatever area is picked', async () => {
      const italian = await search({ cuisine: 'italian' });
      expect(italian.areaCounts).toEqual({ gemmayzeh: 1, verdun: 1 });
      const inVerdun = await search({ cuisine: 'italian', area: 'verdun' });
      expect(inVerdun.total).toBe(1);
      expect(inVerdun.areaCounts).toEqual(italian.areaCounts);
    });

    it('by cuisine', async () => {
      expect(await names({ cuisine: 'italian' })).toEqual([
        'Trattoria Sole Gemmayzeh',
        'Trattoria Sole Verdun',
      ]);
    });

    it('by area, and by city', async () => {
      expect(await names({ area: 'hamra' })).toEqual([
        'Cedar & Thyme Hamra',
        'Taco Nido',
      ]);
      expect((await search({ city: 'Beirut' })).total).toBe(11);
      expect((await search({ city: 'Tripoli' })).total).toBe(0);
    });

    it('by tag: a branch needs any of the picked tags', async () => {
      expect(await names({ tag: 'cozy' })).toEqual([
        'Masala Corner',
        'Sakura Lane',
        'Trattoria Sole Gemmayzeh',
      ]);
      expect(await names({ tag: ['quiet', 'cozy'] })).toEqual([
        'Le Petit Zinc',
        'Masala Corner',
        'Sakura Lane',
        'Trattoria Sole Gemmayzeh',
      ]);
    });

    it('by price per person, inclusive', async () => {
      expect(await names({ maxPrice: 20 })).toEqual([
        'Bedros Grill',
        'Cedar & Thyme Hamra',
        'Masala Corner',
        'Taco Nido',
      ]);
    });

    it('combines filters', async () => {
      expect(
        await names({ cuisine: 'italian', maxPrice: 30, openNow: 'true' }),
      ).toEqual(['Trattoria Sole Gemmayzeh']);
    });
  });

  describe('open now, in Beirut time', () => {
    it('on Monday at 13:00 leaves out the late and closed-on-Monday branches', async () => {
      const result = await search({ openNow: 'true' }, MON_1300);
      expect(result.total).toBe(7);
      expect(result.items.map((item) => item.name)).not.toEqual(
        expect.arrayContaining(['Sakura Lane', 'Bedros Grill', 'Taco Nido']),
      );
      const sole = result.items.find(
        (item) => item.name === 'Trattoria Sole Gemmayzeh',
      );
      expect(sole?.openUntil).toBe(15 * 60 + 30);
      expect(sole?.hasHours).toBe(true);
    });

    it('between lunch and dinner leaves out the split-hours branches', async () => {
      const result = await search({ openNow: 'true' }, MON_1600);
      expect(result.items.map((item) => item.name)).not.toContain(
        'Trattoria Sole Gemmayzeh',
      );
      expect(result.total).toBe(5);
    });

    it('at 01:00 keeps the branches that closed after midnight', async () => {
      const late = ['Smoke & Barrel', 'Taco Nido'];
      expect(await names({ openNow: 'true' }, THU_0100)).toEqual(late);
      // Saturday's 18:00-02:00 still counts on Sunday morning
      expect(await names({ openNow: 'true' }, SUN_0100)).toEqual(late);

      const result = await search({ openNow: 'true' }, THU_0100);
      expect(result.items.map((item) => item.openUntil)).toEqual([120, 120]);
    });

    it('marks closed branches when the filter is off', async () => {
      const result = await search({ area: 'hamra' }, THU_0100);
      const byName = Object.fromEntries(
        result.items.map((item) => [item.name, item.openUntil]),
      );
      expect(byName).toEqual({ 'Cedar & Thyme Hamra': null, 'Taco Nido': 120 });
    });
  });

  describe('keyword', () => {
    it('matches part of a name', async () => {
      expect(await names({ q: 'sole' })).toEqual([
        'Trattoria Sole Gemmayzeh',
        'Trattoria Sole Verdun',
      ]);
    });

    it('matches despite a typo', async () => {
      expect(await names({ q: 'trattria' })).toEqual([
        'Trattoria Sole Gemmayzeh',
        'Trattoria Sole Verdun',
      ]);
      expect(await names({ q: 'sakra' })).toEqual(['Sakura Lane']);
    });

    it('matches cuisine and area names despite a typo', async () => {
      expect(await names({ q: 'lebanse' })).toEqual([
        'Cedar & Thyme Achrafieh',
        'Cedar & Thyme Hamra',
      ]);
      expect(await names({ q: 'hamrra' })).toEqual([
        'Cedar & Thyme Hamra',
        'Taco Nido',
      ]);
    });

    it('matches the description, cuisine and area', async () => {
      expect(await names({ q: 'brisket' })).toEqual(['Smoke & Barrel']);
      expect(await names({ q: 'lebanese' })).toEqual([
        'Cedar & Thyme Achrafieh',
        'Cedar & Thyme Hamra',
      ]);
      expect(await names({ q: 'mar mikhael' })).toEqual([
        'Bedros Grill',
        'Sakura Lane',
      ]);
    });

    it('matches the city, not only the area name', async () => {
      // Only Masala Corner's area (Ras Beirut) has "Beirut" in its name
      expect((await search({ q: 'beirut' })).total).toBe(11);
      expect((await search({ q: 'beirt' })).total).toBe(11);
    });

    it('treats LIKE wildcards literally', async () => {
      expect((await search({ q: '%' })).total).toBe(0);
      expect((await search({ q: '_' })).total).toBe(0);
    });

    it('ranks the closest match first', async () => {
      const result = await search({ q: 'sakura' });
      expect(result.items[0]?.name).toBe('Sakura Lane');
    });
  });

  describe('sort', () => {
    it('by lowest price', async () => {
      const result = await search({ sort: 'price' });
      const prices = result.items.map((item) => item.avgPricePerPerson ?? 0);
      expect(prices).toEqual([...prices].sort((a, b) => a - b));
    });

    it('by most reviewed', async () => {
      const result = await search({ sort: 'reviews' });
      const counts = result.items.map((item) => item.ratingCount);
      expect(counts).toEqual([...counts].sort((a, b) => b - a));
    });
  });

  describe('GET /catalogue/options', () => {
    it('is public, lists Beirut first and "Other" last', async () => {
      const response = await request(app.getHttpServer())
        .get('/catalogue/options')
        .expect(200);
      const body = response.body as CatalogueOptionsResponse;
      expect(body.cities[0]?.name).toBe('Beirut');
      expect(body.cuisines.at(-1)?.slug).toBe('other');
      expect(body.tags.length).toBeGreaterThan(0);
    });

    it('names areas with no branch too, for old links to them', async () => {
      const response = await request(app.getHttpServer())
        .get('/catalogue/options')
        .expect(200);
      const areas = (response.body as CatalogueOptionsResponse).cities.flatMap(
        (city) => city.areas,
      );
      expect(areas).toContainEqual({
        slug: 'tariq-el-jdideh',
        name: 'Tariq El Jdideh',
      });
      // The menu hides it, because it has no count
      const { areaCounts } = await search({});
      expect(areaCounts).not.toHaveProperty('tariq-el-jdideh');
    });
  });
});
