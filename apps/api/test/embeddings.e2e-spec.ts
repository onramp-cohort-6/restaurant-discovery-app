import { randomUUID } from 'node:crypto';
import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import type { EmbeddingsRebuildResponse } from '@repo/contracts';
// The owner's connection: test data isn't held back by row-level security
import { prisma } from '@repo/db';
import { AppModule } from './../src/app.module';
import { setupApp } from './../src/app.setup';
import { AiService } from './../src/ai/ai.service';
import { SESSION_COOKIE_NAME } from './../src/auth/session.constants';
import { SessionService } from './../src/auth/session.service';
import { EmbeddingsProcessor } from './../src/embeddings/embeddings.processor';
import { EmbeddingsService } from './../src/embeddings/embeddings.service';
import { toVectorLiteral } from './../src/embeddings/vector-literal';
import { VectorSearchService } from './../src/embeddings/vector-search.service';

// Never calls OpenAI: AiService is replaced by a fake that gives each text a
// vector pointing in its own direction, so the nearest match is predictable.
// Needs Postgres with pgvector, Redis and the seed's cuisines and areas.
// Creates its own restaurants and users, and deletes them at the end.
describe('Embeddings and vectorSearch (e2e)', () => {
  let app: INestApplication<App>;
  let embeddings: EmbeddingsService;
  let search: VectorSearchService;
  const directions = new Map<string, number>();
  const restaurantIds: string[] = [];
  const userIds: string[] = [];

  // A unit vector along one axis per distinct word in `direction`
  const vectorFor = (direction: string) => {
    if (!directions.has(direction)) directions.set(direction, directions.size);
    const vector = Array<number>(1536).fill(0);
    vector[directions.get(direction)!] = 1;
    return vector;
  };
  const fakeAi = {
    isEnabled: true,
    embed: jest.fn((texts: string[]) =>
      Promise.resolve(texts.map((text) => vectorFor(text.split(' ')[0]!))),
    ),
  };

  async function createBranch(name: string, restaurantName = name) {
    const [cuisine, area] = await Promise.all([
      prisma.cuisine.findFirstOrThrow(),
      prisma.area.findFirstOrThrow(),
    ]);
    const restaurant = await prisma.restaurant.create({
      data: {
        name: `${restaurantName} ${randomUUID()}`,
        cuisineId: cuisine.id,
      },
    });
    restaurantIds.push(restaurant.id);
    return prisma.branch.create({
      data: { name, restaurantId: restaurant.id, areaId: area.id },
    });
  }

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(AiService)
      .useValue(fakeAi)
      // No worker: it would share Redis with `npm run dev` and could save
      // fake vectors for real jobs. The tests call embedBranch() directly.
      .overrideProvider(EmbeddingsProcessor)
      .useValue({})
      .compile();

    app = moduleFixture.createNestApplication();
    setupApp(app);
    await app.init();
    embeddings = app.get(EmbeddingsService);
    search = app.get(VectorSearchService);
  });

  afterAll(async () => {
    // Cascades to branches, reviews and their vectors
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

  it('embeds a branch once, and again only when its page changes', async () => {
    const branch = await createBranch('Ramen');
    const ids = { branchId: branch.id, restaurantId: branch.restaurantId };

    await expect(embeddings.embedBranch(ids)).resolves.toBe('embedded');
    await expect(embeddings.embedBranch(ids)).resolves.toBe('unchanged');
    expect(fakeAi.embed).toHaveBeenCalledTimes(1);

    await prisma.branch.update({
      where: { id: branch.id },
      data: { avgPricePerPerson: 30 },
    });
    await expect(embeddings.embedBranch(ids)).resolves.toBe('embedded');
    expect(await prisma.branchEmbedding.count({ where: ids })).toBe(1);
  });

  it('finds the nearest branch, and ranks only the candidates it is given', async () => {
    const falafel = await createBranch('Falafel');
    const sushi = await createBranch('Sushi');
    const tacos = await createBranch('Tacos');
    for (const branch of [falafel, sushi, tacos]) {
      await embeddings.embedBranch({
        branchId: branch.id,
        restaurantId: branch.restaurantId,
      });
    }

    const [nearest] = await search.search(
      { kind: 'public' },
      vectorFor('Sushi'),
      { limit: 3 },
    );
    expect(nearest).toEqual({ id: sushi.id, distance: 0 });

    // Sushi is the closest overall, but it isn't a candidate
    const ranked = await search.search({ kind: 'public' }, vectorFor('Sushi'), {
      limit: 5,
      ids: [falafel.id, tacos.id],
    });
    expect(ranked.map((match) => match.id).sort()).toEqual(
      [falafel.id, tacos.id].sort(),
    );
  });

  it('drops an archived branch from search and from the table', async () => {
    const branch = await createBranch('Shawarma');
    const ids = { branchId: branch.id, restaurantId: branch.restaurantId };
    await embeddings.embedBranch(ids);

    await prisma.branch.update({
      where: { id: branch.id },
      data: { archivedAt: new Date() },
    });
    const found = await search.search(
      { kind: 'public' },
      vectorFor('Shawarma'),
      { limit: 5, ids: [branch.id] },
    );
    expect(found).toEqual([]);

    await expect(embeddings.embedBranch(ids)).resolves.toBe('removed');
    expect(await prisma.branchEmbedding.count({ where: ids })).toBe(0);
  });

  it("keeps a restaurant search to that restaurant's visible reviews", async () => {
    const [mine, theirs] = await Promise.all([
      createBranch('Mine'),
      createBranch('Theirs'),
    ]);
    const addReview = async (
      branch: { id: string; restaurantId: string },
      hiddenAt: Date | null = null,
    ) => {
      const review = await prisma.review.create({
        data: {
          branchId: branch.id,
          restaurantId: branch.restaurantId,
          source: 'IMPORT',
          authorName: 'Test',
          rating: 4,
          body: 'Good',
          hiddenAt,
        },
      });
      // Every review gets the same vector: only the scope tells them apart
      await prisma.$executeRaw`
        INSERT INTO "ReviewEmbedding"
          ("id", "reviewId", "branchId", "restaurantId", "embedding", "model", "updatedAt")
        VALUES (${randomUUID()}, ${review.id}, ${branch.id}, ${branch.restaurantId},
          ${toVectorLiteral(vectorFor('Review'))}::vector, 'text-embedding-3-small', now())`;
      return review;
    };
    const visible = await addReview(mine);
    await addReview(mine, new Date()); // Hidden by an admin
    await addReview(theirs);

    const found = await search.search(
      { kind: 'restaurant', restaurantId: mine.restaurantId },
      vectorFor('Review'),
      { limit: 10 },
    );
    expect(found.map((match) => match.id)).toEqual([visible.id]);
  });

  it('lets only admins queue a rebuild', async () => {
    const signIn = async (role: 'MEMBER' | 'SUPER_ADMIN') => {
      const user = await prisma.user.create({
        data: {
          email: `embeddings-${randomUUID()}@example.com`,
          firstName: 'Embeddings',
          lastName: 'Test',
          role,
        },
      });
      userIds.push(user.id);
      const session = await app.get(SessionService).createSession(user.id);
      return `${SESSION_COOKIE_NAME}=${session}`;
    };
    // Don't queue the real catalogue: the worker would embed it
    const queueAll = jest
      .spyOn(embeddings, 'queueAllBranches')
      .mockResolvedValue(11);

    try {
      await request(app.getHttpServer())
        .post('/admin/embeddings/branches')
        .set('Cookie', await signIn('MEMBER'))
        .expect(403);
      const response = await request(app.getHttpServer())
        .post('/admin/embeddings/branches')
        .set('Cookie', await signIn('SUPER_ADMIN'))
        .expect(202);
      expect(response.body as EmbeddingsRebuildResponse).toEqual({
        queued: 11,
      });
    } finally {
      queueAll.mockRestore();
    }
  });
});
