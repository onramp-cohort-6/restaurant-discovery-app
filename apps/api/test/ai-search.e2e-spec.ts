import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { AiSearchResponse } from '@repo/contracts';
import request from 'supertest';
import { App } from 'supertest/types';
import { AiService } from './../src/ai/ai.service';
import { AppModule } from './../src/app.module';
import { setupApp } from './../src/app.setup';
import { SESSION_COOKIE_NAME } from './../src/auth/session.constants';
import { SessionService } from './../src/auth/session.service';
import { PrismaService } from './../src/database/prisma.service';
import { EmbeddingsProcessor } from './../src/embeddings/embeddings.processor';
import { EmbeddingsService } from './../src/embeddings/embeddings.service';

// Never calls OpenAI: AiService is a fake. Creates its own cuisine, so the
// other branches in the database never match, and deletes everything it made.
describe('AI search (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let cookie: string;
  let userId: string;
  let cuisineId: string;
  let archivedId: string;
  const slug = `ai-search-${randomUUID().slice(0, 8)}`;

  const axis = (position: number) => {
    const vector = Array<number>(1536).fill(0);
    vector[position] = 1;
    return vector;
  };
  const filters = {
    cuisines: [slug],
    areas: [] as string[],
    city: null,
    tags: [] as string[],
    maxPrice: null as number | null,
    openNow: false,
  };
  const fakeAi = {
    isEnabled: true,
    extract: jest.fn(),
    // The sentence and the "Garden" branch point the same way
    embed: jest.fn((texts: string[]) =>
      Promise.resolve(texts.map((text) => axis(/garden/i.test(text) ? 0 : 1))),
    ),
  };
  const post = (body: object) =>
    request(app.getHttpServer())
      .post('/ai-search')
      .set('Cookie', cookie)
      .send(body);
  const search = (query: unknown) => post({ query });
  const reasonFor = 'A garden in the middle of town.';

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(AiService)
      .useValue(fakeAi)
      .overrideProvider(EmbeddingsProcessor)
      .useValue({})
      .compile();
    app = module.createNestApplication();
    setupApp(app);
    await app.init();
    prisma = app.get(PrismaService);

    const user = await prisma.user.create({
      data: {
        email: `${slug}@example.com`,
        firstName: 'AI',
        lastName: 'Search',
      },
    });
    userId = user.id;
    const session = await app.get(SessionService).createSession(user.id);
    cookie = `${SESSION_COOKIE_NAME}=${session}`;

    const area = await prisma.area.findFirstOrThrow();
    const cuisine = await prisma.cuisine.create({ data: { slug, name: slug } });
    cuisineId = cuisine.id;
    const restaurant = await prisma.restaurant.create({
      data: { name: slug, cuisineId },
    });
    const addBranch = (name: string, ratingAvg: number, archived = false) =>
      prisma.branch.create({
        data: {
          name,
          restaurantId: restaurant.id,
          areaId: area.id,
          avgPricePerPerson: 40,
          ratingAvg,
          ratingCount: 1,
          archivedAt: archived ? new Date() : null,
        },
      });
    const embedded = [
      await addBranch('Garden', 3),
      await addBranch('Rooftop', 5),
    ];
    for (const { id, restaurantId } of embedded) {
      await app
        .get(EmbeddingsService)
        .embedBranch({ branchId: id, restaurantId });
    }
    archivedId = (await addBranch('Garden closed', 5, true)).id;
  }, 30_000);

  const answer = (found: typeof filters) =>
    fakeAi.extract.mockImplementation(({ name }: { name: string }) =>
      Promise.resolve(
        name === 'search_filters'
          ? found
          : { reasons: [{ place: 1, reason: reasonFor }] },
      ),
    );
  beforeEach(() => {
    fakeAi.extract.mockClear();
    answer(filters);
  });

  // Setup may have failed halfway, and Prisma ignores an undefined filter:
  // without these checks, deleteMany would delete every restaurant
  afterAll(async () => {
    if (cuisineId) {
      await prisma.restaurant.deleteMany({ where: { cuisineId } });
      await prisma.cuisine.delete({ where: { id: cuisineId } });
    }
    if (userId) {
      await app.get(SessionService).deleteAllUserSessions(userId);
      await prisma.user.delete({ where: { id: userId } });
    }
    await app?.close();
  });

  it('is for signed-in users only', () =>
    request(app.getHttpServer())
      .post('/ai-search')
      .send({ query: 'a garden' })
      .expect(401));

  it.each([['no'], ['x'.repeat(301)], ['a null \0 byte'], [undefined]])(
    'refuses a bad sentence (%#)',
    async (query) => {
      await search(query).expect(400);
    },
  );

  it('ranks by meaning ahead of rating, without archived branches', async () => {
    const response = await search('dinner in a garden').expect(200);
    const body = response.body as AiSearchResponse;
    expect(body.items.map(({ name }) => name)).toEqual(['Garden', 'Rooftop']);
    expect(body.items.map(({ reason }) => reason)).toEqual([reasonFor, null]);
    expect(body.items.map(({ id }) => id)).not.toContain(archivedId);
    expect(body).toMatchObject({
      relaxed: null,
      filters: { cuisine: [slug] },
      remainingToday: 29,
    });
  });

  it('drops the price when nothing is that cheap, and counts the search', async () => {
    const first = await search('a garden').expect(200);
    const { remainingToday } = first.body as AiSearchResponse;
    answer({ ...filters, maxPrice: 10 });
    const response = await search('a garden under $10').expect(200);
    const body = response.body as AiSearchResponse;
    expect(body.items).toHaveLength(2);
    expect(body).toMatchObject({
      relaxed: 'maxPrice',
      remainingToday: remainingToday! - 1,
    });
  });

  it('takes changed filters back, and refuses a follow-up without them', async () => {
    const { body } = (await search('a garden').expect(200)) as {
      body: AiSearchResponse;
    };
    fakeAi.extract.mockClear();
    const response = await post({
      query: 'a garden',
      filters: { ...body.filters, maxPrice: 50 },
    }).expect(200);
    expect((response.body as AiSearchResponse).applied.maxPrice).toBe(50);
    expect(fakeAi.extract).toHaveBeenCalledTimes(1); // Only the reasons

    await post({ query: 'a garden', refinement: 'cheaper' }).expect(400);
  });

  it('shows how many searches are left', async () => {
    const { body } = (await search('a garden').expect(200)) as {
      body: AiSearchResponse;
    };
    const response = await request(app.getHttpServer())
      .get('/ai-search/quota')
      .set('Cookie', cookie)
      .expect(200);
    expect(response.body).toEqual({
      enabled: true,
      dailyLimit: 30,
      remainingToday: body.remainingToday,
    });
  });
});
