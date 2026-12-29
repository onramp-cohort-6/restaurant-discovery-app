import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import type {
  AdminRestaurantResponse,
  PortalBranchListResponse,
  PortalBranchResponse,
} from '@repo/contracts';
// The owner's connection: test data isn't held back by row-level security
import { prisma } from '@repo/db';
import { AppModule } from './../src/app.module';
import { setupApp } from './../src/app.setup';
import { SESSION_COOKIE_NAME } from './../src/auth/session.constants';
import { SessionService } from './../src/auth/session.service';
import { EmbeddingsService } from './../src/embeddings/embeddings.service';
import { StorageService } from './../src/storage/storage.service';

// The smallest file that reads as a PNG: its 8-byte signature
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]);

// Needs Postgres, Redis and RustFS with the seed loaded: run `npm run setup`.
// The accounts and restaurants it edits are its own, deleted at the end.
describe('Admin editing of restaurants (e2e)', () => {
  let app: INestApplication<App>;
  let sessions: SessionService;
  const embeddings = {
    queueBranch: jest.fn().mockResolvedValue(undefined),
    queueRestaurant: jest.fn().mockResolvedValue(undefined),
  };
  const run = randomUUID().slice(0, 8);
  const userIds: string[] = [];
  const restaurantIds: string[] = [];
  let admin: string;
  let owner: string;
  let diner: string;
  // `mine` is claimed, with two branches; `other` is unclaimed, with one
  let mine: { id: string; branches: string[] };
  let other: { id: string; branches: string[] };

  const signIn = async (name: string, role: 'MEMBER' | 'SUPER_ADMIN') => {
    const user = await prisma.user.create({
      data: {
        firstName: name,
        lastName: 'Test',
        email: `editing-e2e-${run}-${name.toLowerCase()}@example.com`,
        role,
      },
    });
    userIds.push(user.id);
    return {
      id: user.id,
      cookie: `${SESSION_COOKIE_NAME}=${await sessions.createSession(user.id)}`,
    };
  };
  const newRestaurant = async (names: string[], claimedAt: Date | null) => {
    const cuisine = await prisma.cuisine.findFirstOrThrow({
      where: { slug: 'italian' },
    });
    const area = await prisma.area.findFirstOrThrow({
      where: { slug: 'badaro' },
    });
    const { id } = await prisma.restaurant.create({
      data: { name: `Editing ${run}`, cuisineId: cuisine.id, claimedAt },
    });
    restaurantIds.push(id);
    const branches: string[] = [];
    for (const name of names) {
      const branch = await prisma.branch.create({
        data: { name, restaurantId: id, areaId: area.id },
      });
      branches.push(branch.id);
    }
    return { id, branches };
  };

  const send = (
    method: 'get' | 'post' | 'put' | 'patch' | 'delete',
    path: string,
    body?: object,
    cookie = admin,
  ) =>
    request(app.getHttpServer())[method](path).set('Cookie', cookie).send(body);
  const branchPath = (
    { id, branches }: { id: string; branches: string[] },
    index = 0,
  ) => `/admin/restaurants/${id}/branches/${branches[index]}`;
  const readBranch = async (path: string) =>
    (await send('get', path).expect(200)).body as PortalBranchResponse;
  const form = (version: string, changes: object = {}) => ({
    name: 'Edited',
    areaSlug: 'badaro',
    address: '',
    phone: null,
    mapUrl: null,
    avgPricePerPerson: 25,
    openingHours: [],
    tagSlugs: [],
    version,
    ...changes,
  });

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(EmbeddingsService)
      .useValue(embeddings)
      .compile();
    app = moduleFixture.createNestApplication();
    setupApp(app);
    await app.init();
    sessions = app.get(SessionService);

    mine = await newRestaurant(['One', 'Two'], new Date());
    other = await newRestaurant(['Only'], null);
    admin = (await signIn('Admin', 'SUPER_ADMIN')).cookie;
    diner = (await signIn('Diner', 'MEMBER')).cookie;
    const ownerUser = await signIn('Owner', 'MEMBER');
    owner = ownerUser.cookie;
    await prisma.membership.create({
      data: { userId: ownerUser.id, restaurantId: mine.id, role: 'OWNER' },
    });
  });

  afterAll(async () => {
    const photos = await prisma.branchPhoto.findMany({
      where: { restaurantId: { in: restaurantIds } },
      select: { path: true },
    });
    const storage = app.get(StorageService);
    await Promise.all(photos.map(({ path }) => storage.deleteObject(path)));
    for (const id of userIds) await sessions.deleteAllUserSessions(id);
    await prisma.restaurant.deleteMany({
      where: { id: { in: restaurantIds } },
    });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await app.close();
    await prisma.$disconnect();
  });

  it('refuses diners and the restaurant’s own owner on every route', async () => {
    const restaurant = `/admin/restaurants/${mine.id}`;
    const branch = branchPath(mine);
    const routes = [
      ['get', '/admin/areas'],
      ['get', restaurant],
      ['patch', restaurant],
      ['post', `${restaurant}/logo`],
      ['delete', `${restaurant}/logo`],
      ['get', `${restaurant}/branches`],
      ['get', branch],
      ['put', branch],
      ['post', `${branch}/archive`],
      ['post', `${branch}/restore`],
      ['post', `${branch}/photos`],
      ['patch', `${branch}/photos`],
      ['delete', `${branch}/photos/${randomUUID()}`],
    ] as const;
    for (const [method, path] of routes) {
      for (const cookie of [diner, owner]) {
        await send(method, path, undefined, cookie).expect(403);
      }
    }
  });

  it('edits the settings of a claimed and an unclaimed restaurant', async () => {
    for (const [restaurant, claimed] of [
      [mine, true],
      [other, false],
    ] as const) {
      const path = `/admin/restaurants/${restaurant.id}`;
      const response = await send('patch', path, {
        description: 'Set by an admin',
        cuisineSlug: 'french',
      }).expect(200);
      expect(response.body as AdminRestaurantResponse).toMatchObject({
        name: `Editing ${run}`,
        description: 'Set by an admin',
        cuisine: { slug: 'french' },
        claimed,
        overwrittenByImport: false,
      });
      expect(embeddings.queueRestaurant).toHaveBeenCalledWith(restaurant.id);
    }
    await send('patch', `/admin/restaurants/${mine.id}`, { name: '' }).expect(
      400,
    );
  });

  it('warns that the next import replaces an imported, unclaimed listing', async () => {
    const importRun = await prisma.importRun.create({
      data: {
        source: `e2e-${run}`,
        items: {
          create: {
            restaurantId: other.id,
            entity: 'RESTAURANT',
            externalId: run,
            action: 'CREATED',
          },
        },
      },
    });
    try {
      const response = await send(
        'get',
        `/admin/restaurants/${other.id}`,
      ).expect(200);
      expect(
        (response.body as AdminRestaurantResponse).overwrittenByImport,
      ).toBe(true);
    } finally {
      await prisma.importRun.delete({ where: { id: importRun.id } });
    }
  });

  it('saves a branch, with the tags it adds marked ADMIN', async () => {
    const path = branchPath(other);
    const { version } = await readBranch(path);
    const tag = await prisma.tag.findFirstOrThrow();
    const response = await send(
      'put',
      path,
      form(version, {
        openingHours: [{ dayOfWeek: 1, opensAt: 720, closesAt: 1320 }],
        tagSlugs: [tag.slug],
      }),
    ).expect(200);
    expect(response.body as PortalBranchResponse).toMatchObject({
      name: 'Edited',
      openingHours: [{ dayOfWeek: 1, opensAt: 720, closesAt: 1320 }],
      tags: [{ slug: tag.slug, source: 'ADMIN' }],
    });
    expect(embeddings.queueBranch).toHaveBeenCalledWith(
      other.branches[0],
      other.id,
    );
  });

  it('refuses a save that would undo the owner’s', async () => {
    const path = branchPath(mine);
    const { version } = await readBranch(path);
    await send(
      'put',
      `/portal/branches/${mine.branches[0]}`,
      form(version, { name: 'By the owner' }),
      owner,
    ).expect(200);
    await send('put', path, form(version, { name: 'By the admin' })).expect(
      409,
    );
    expect((await readBranch(path)).name).toBe('By the owner');
  });

  it('archives and restores a branch, but never the last open one', async () => {
    await send('post', `${branchPath(other)}/archive`).expect(409);

    const path = branchPath(mine, 1);
    await send('post', `${path}/archive`).expect(201);
    const response = await send(
      'get',
      `/admin/restaurants/${mine.id}/branches`,
    ).expect(200);
    expect(
      (response.body as PortalBranchListResponse).items.map(
        (item) => item.archived,
      ),
    ).toEqual([false, true]);
    await send('post', `${path}/restore`).expect(201);
    expect((await readBranch(path)).archived).toBe(false);
  });

  it('adds and removes photos and the logo', async () => {
    const upload = (path: string) =>
      request(app.getHttpServer())
        .post(path)
        .set('Cookie', admin)
        .attach('file', PNG, 'photo.png');
    const path = branchPath(other);
    const response = await upload(`${path}/photos`).expect(201);
    const [photo] = (response.body as PortalBranchResponse).photos;
    const after = await send('delete', `${path}/photos/${photo!.id}`).expect(
      200,
    );
    expect((after.body as PortalBranchResponse).photos).toEqual([]);

    const restaurant = `/admin/restaurants/${other.id}`;
    const withLogo = await upload(`${restaurant}/logo`).expect(201);
    expect((withLogo.body as AdminRestaurantResponse).logoUrl).not.toBeNull();
    const without = await send('delete', `${restaurant}/logo`).expect(200);
    expect((without.body as AdminRestaurantResponse).logoUrl).toBeNull();
    await upload(`/admin/restaurants/${randomUUID()}/logo`).expect(404);
  });

  it('answers 404 for a branch of another restaurant, and unknown ones', async () => {
    const mismatch = branchPath({ id: mine.id, branches: other.branches });
    await send('get', mismatch).expect(404);
    await send('put', mismatch, form('x')).expect(404);
    await send('post', `${mismatch}/archive`).expect(404);
    await send('post', `${mismatch}/restore`).expect(404);
    await send('get', `/admin/restaurants/${randomUUID()}`).expect(404);
    await send('patch', `/admin/restaurants/${randomUUID()}`, {
      name: 'X',
    }).expect(404);
  });
});
