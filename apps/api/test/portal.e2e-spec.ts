import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import type { PortalBranchResponse } from '@repo/contracts';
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
// Writes go to a branch this suite adds to Cedar & Thyme and deletes at the end;
// seeded rows are only read, or saved unchanged.
describe('Owner portal (e2e)', () => {
  let app: INestApplication<App>;
  let sessions: SessionService;
  let storage: StorageService;
  const sessionIds: string[] = [];
  const createdBranchIds: string[] = [];
  // No embed jobs from this suite: it checks they are queued, not what they do
  const embeddings = {
    queueBranch: jest.fn().mockResolvedValue(undefined),
    queueRestaurant: jest.fn().mockResolvedValue(0),
    queueAllBranches: jest.fn().mockResolvedValue(0),
  };

  // Seeded rows: Cedar & Thyme (A) and Trattoria Sole (B)
  let cedar: { id: string; name: string };
  let achrafieh: { id: string }; // Cedar & Thyme
  let hamra: { id: string; phone: string | null }; // Cedar & Thyme, its manager's branch
  let gemmayzeh: { id: string }; // Trattoria Sole
  let verdun: { id: string }; // Trattoria Sole, its manager's branch

  // Session cookies
  let ownerCedar: string;
  let managerCedar: string;
  let ownerSole: string;
  let diner: string;
  let admin: string;

  const signIn = async (email: string) => {
    const user = await prisma.user.findUniqueOrThrow({ where: { email } });
    const sessionId = await sessions.createSession(user.id);
    sessionIds.push(sessionId);
    return `${SESSION_COOKIE_NAME}=${sessionId}`;
  };
  const seededBranch = (externalId: string) =>
    prisma.branch.findFirstOrThrow({
      where: { externalSource: 'seed', externalId },
      select: { id: true, phone: true },
    });

  const http = () => request(app.getHttpServer());
  const get = (path: string, cookie: string) =>
    http().get(path).set('Cookie', cookie);
  const patch = (path: string, cookie: string, body: object) =>
    http().patch(path).set('Cookie', cookie).send(body);
  // The editor's Save: sends the branch's current version, as an editor that
  // just loaded it would, unless the body brings its own
  const put = (path: string, cookie: string, body: object) => ({
    expect: async (status: number) => {
      const current = await http().get(path).set('Cookie', cookie);
      const loaded = (current.body as { version?: string }).version;
      const version = (body as { version?: string }).version ?? loaded;
      return http()
        .put(path)
        .set('Cookie', cookie)
        .send({ ...body, version: version ?? 'none' })
        .expect(status);
    },
  });
  const post = (path: string, cookie: string, body?: object) =>
    http().post(path).set('Cookie', cookie).send(body);
  const upload = (path: string, cookie: string) =>
    http().post(path).set('Cookie', cookie).attach('file', PNG, 'photo.png');

  // A whole branch form, as the portal sends it
  const branchForm = (changes: object = {}) => ({
    name: 'Cedar & Thyme Test',
    areaSlug: 'badaro',
    address: '',
    phone: null,
    mapUrl: null,
    avgPricePerPerson: 25,
    openingHours: [],
    tagSlugs: [],
    ...changes,
  });

  const newBranch = async (name: string) => {
    const response = await post(
      '/portal/branches',
      ownerCedar,
      branchForm({ name }),
    ).expect(201);
    const branch = response.body as PortalBranchResponse;
    createdBranchIds.push(branch.id);
    return branch;
  };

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
    storage = app.get(StorageService);

    cedar = await prisma.restaurant.findFirstOrThrow({
      where: { externalSource: 'seed', externalId: 'cedar-thyme' },
      select: { id: true, name: true },
    });
    [achrafieh, hamra, gemmayzeh, verdun] = await Promise.all([
      seededBranch('cedar-achrafieh'),
      seededBranch('cedar-hamra'),
      seededBranch('sole-gemmayzeh'),
      seededBranch('sole-verdun'),
    ]);

    ownerCedar = await signIn('owner.cedar@example.com');
    managerCedar = await signIn('manager.cedar@example.com');
    ownerSole = await signIn('owner.sole@example.com');
    diner = await signIn('member@example.com');
    admin = await signIn('admin@restaurant-discovery-app.local');
  });

  afterAll(async () => {
    await Promise.all(sessionIds.map((id) => sessions.deleteSession(id)));
    if (createdBranchIds.length > 0) {
      const photos = await prisma.branchPhoto.findMany({
        where: { branchId: { in: createdBranchIds } },
        select: { path: true },
      });
      await Promise.all(
        photos.map((photo) => storage.deleteObject(photo.path)),
      );
      // Cascades to the branch's hours, tags and photo rows
      await prisma.branch.deleteMany({
        where: { id: { in: createdBranchIds }, restaurantId: cedar.id },
      });
    }
    await app.close();
    await prisma.$disconnect();
  });

  describe('who gets in', () => {
    it('refuses diners and admins: they have no membership', async () => {
      for (const cookie of [diner, admin]) {
        await get('/portal', cookie).expect(403);
        await get('/portal/branches', cookie).expect(403);
        await get(`/portal/branches/${hamra.id}`, cookie).expect(403);
      }
    });

    it('refuses visitors', () => http().get('/portal').expect(401));

    it('gives the owner their restaurant, and the manager their branch', async () => {
      const owner = await get('/portal', ownerCedar).expect(200);
      expect(owner.body).toMatchObject({
        role: 'OWNER',
        restaurant: { id: cedar.id, name: cedar.name },
        branch: null,
      });

      const manager = await get('/portal', managerCedar).expect(200);
      expect(manager.body).toMatchObject({
        role: 'MANAGER',
        restaurant: { id: cedar.id, branchCount: 1 },
        branch: { id: hamra.id },
      });
    });

    it('keeps restaurant settings, adding and archiving to the owner', async () => {
      await get('/portal/restaurant', managerCedar).expect(403);
      await patch('/portal/restaurant', managerCedar, { name: 'Mine' }).expect(
        403,
      );
      await upload('/portal/restaurant/logo', managerCedar).expect(403);
      await post('/portal/branches', managerCedar, branchForm()).expect(403);
      await post(`/portal/branches/${hamra.id}/archive`, managerCedar).expect(
        403,
      );
    });
  });

  describe('tenant isolation', () => {
    it("lists only the owner's own restaurant's branches", async () => {
      const response = await get('/portal/branches', ownerCedar).expect(200);
      const ids = (response.body as { items: { id: string }[] }).items.map(
        (item) => item.id,
      );
      expect(ids).toEqual(expect.arrayContaining([achrafieh.id, hamra.id]));
      expect(ids).not.toContain(gemmayzeh.id);
      expect(ids).not.toContain(verdun.id);
    });

    it("answers 404 to Cedar & Thyme's owner on Trattoria Sole's branches", async () => {
      const id = gemmayzeh.id;
      await get(`/portal/branches/${id}`, ownerCedar).expect(404);
      await put(`/portal/branches/${id}`, ownerCedar, branchForm()).expect(404);
      await upload(`/portal/branches/${id}/photos`, ownerCedar).expect(404);
      await patch(`/portal/branches/${id}/photos`, ownerCedar, {
        photoIds: [],
      }).expect(404);
      await post(`/portal/branches/${id}/archive`, ownerCedar).expect(404);
      await post(`/portal/branches/${id}/restore`, ownerCedar).expect(404);
    });

    it("answers 404 to Cedar & Thyme's manager on Trattoria Sole's branch", async () => {
      await get(`/portal/branches/${verdun.id}`, managerCedar).expect(404);
      await put(
        `/portal/branches/${verdun.id}`,
        managerCedar,
        branchForm(),
      ).expect(404);
      await upload(`/portal/branches/${verdun.id}/photos`, managerCedar).expect(
        404,
      );
    });

    it('answers 404 to a manager on another branch of their own restaurant', async () => {
      await get(`/portal/branches/${achrafieh.id}`, managerCedar).expect(404);
      await put(
        `/portal/branches/${achrafieh.id}`,
        managerCedar,
        branchForm(),
      ).expect(404);
      await upload(
        `/portal/branches/${achrafieh.id}/photos`,
        managerCedar,
      ).expect(404);

      const list = await get('/portal/branches', managerCedar).expect(200);
      expect(
        (list.body as { items: { id: string }[] }).items.map((i) => i.id),
      ).toEqual([hamra.id]);
    });

    it("answers 404 on a photo of another restaurant's branch", async () => {
      const branch = await newBranch('Cedar & Thyme Photo Test');
      const added = await upload(
        `/portal/branches/${branch.id}/photos`,
        ownerCedar,
      ).expect(201);
      const photoId = (added.body as PortalBranchResponse).photos[0]!.id;

      // Trattoria Sole's owner can't reach it by its ID
      await http()
        .delete(`/portal/branches/${branch.id}/photos/${photoId}`)
        .set('Cookie', ownerSole)
        .expect(404);
      await http()
        .delete(`/portal/branches/${gemmayzeh.id}/photos/${photoId}`)
        .set('Cookie', ownerSole)
        .expect(404);
      expect(await prisma.branchPhoto.count({ where: { id: photoId } })).toBe(
        1,
      );
    });

    it('lets a manager save their own branch (unchanged)', async () => {
      const path = `/portal/branches/${hamra.id}`;
      const current = (await get(path, managerCedar).expect(200))
        .body as PortalBranchResponse;
      const response = await put(path, managerCedar, {
        name: current.name,
        areaSlug: current.area.slug,
        address: current.address,
        phone: current.phone,
        mapUrl: current.mapUrl,
        avgPricePerPerson: current.avgPricePerPerson,
        openingHours: current.openingHours,
        tagSlugs: current.tags.map((tag) => tag.slug),
      }).expect(200);
      expect(response.body).toEqual({
        ...current,
        photos: expect.any(Array) as unknown,
      });
    });
  });

  describe('branches', () => {
    it('adds a branch to the owner’s restaurant', async () => {
      const branch = await newBranch('Cedar & Thyme Badaro');
      expect(branch).toMatchObject({
        name: 'Cedar & Thyme Badaro',
        area: { slug: 'badaro' },
        address: null,
        avgPricePerPerson: 25,
        archived: false,
        openingHours: [],
        tags: [],
        photos: [],
      });
      const row = await prisma.branch.findUniqueOrThrow({
        where: { id: branch.id },
        select: { restaurantId: true },
      });
      expect(row.restaurantId).toBe(cedar.id);
    });

    it('saves details, hours and tags together', async () => {
      const branch = await newBranch('Cedar & Thyme Editor');
      const response = await put(
        `/portal/branches/${branch.id}`,
        ownerCedar,
        branchForm({
          phone: '01 234 567',
          openingHours: [
            { dayOfWeek: 5, opensAt: 1200, closesAt: 1560 },
            { dayOfWeek: 1, opensAt: 720, closesAt: 900 },
          ],
          tagSlugs: ['quiet', 'romantic'],
        }),
      ).expect(200);
      expect(embeddings.queueBranch).toHaveBeenCalledWith(branch.id, cedar.id);
      expect(response.body).toMatchObject({
        phone: '01 234 567',
        openingHours: [
          { dayOfWeek: 1, opensAt: 720, closesAt: 900 },
          { dayOfWeek: 5, opensAt: 1200, closesAt: 1560 },
        ],
        tags: [
          { slug: 'quiet', source: 'OWNER' },
          { slug: 'romantic', source: 'OWNER' },
        ],
      });

      // A removed tag is turned off, not deleted
      await put(
        `/portal/branches/${branch.id}`,
        ownerCedar,
        branchForm({ tagSlugs: ['romantic'] }),
      ).expect(200);
      const quiet = await prisma.branchTag.findFirstOrThrow({
        where: { branchId: branch.id, tag: { slug: 'quiet' } },
        select: { active: true },
      });
      expect(quiet.active).toBe(false);
    });

    it('refuses overlapping hours and unknown tags', async () => {
      const branch = await newBranch('Cedar & Thyme Rules');
      const path = `/portal/branches/${branch.id}`;
      await put(
        path,
        ownerCedar,
        branchForm({
          openingHours: [
            { dayOfWeek: 1, opensAt: 720, closesAt: 960 },
            { dayOfWeek: 1, opensAt: 900, closesAt: 1200 },
          ],
        }),
      ).expect(400);
      await put(
        path,
        ownerCedar,
        branchForm({ tagSlugs: ['no-such-tag'] }),
      ).expect(400);
      await put(path, ownerCedar, branchForm({ name: '  ' })).expect(400);
      await put(
        path,
        ownerCedar,
        branchForm({ mapUrl: 'javascript:alert(1)' }),
      ).expect(400);
      // A null byte would reach Postgres and fail with a 500
      await put(path, ownerCedar, branchForm({ areaSlug: 'bad\0' })).expect(
        400,
      );
      await put(path, ownerCedar, branchForm({ tagSlugs: ['bad\0'] })).expect(
        400,
      );
    });

    it('refuses a save made against an older version, so it undoes nothing', async () => {
      const branch = await newBranch('Cedar & Thyme Versions');
      const path = `/portal/branches/${branch.id}`;
      const opened = branch.version;

      // Another tab closes Mondays
      const monday = [{ dayOfWeek: 1, opensAt: 720, closesAt: 1320 }];
      await put(path, ownerCedar, branchForm({ openingHours: monday })).expect(
        200,
      );

      // The first tab, still on the old version, changes only the phone
      const refused = await put(
        path,
        ownerCedar,
        branchForm({ phone: '01 999 999', version: opened }),
      ).expect(409);
      expect((refused.body as { message: string }).message).toMatch(
        /changed since you opened it/,
      );
      const now = (await get(path, ownerCedar).expect(200))
        .body as PortalBranchResponse;
      expect(now.openingHours).toEqual(monday);
      expect(now.phone).toBeNull();
    });

    it('keeps the version when only a photo changes', async () => {
      const branch = await newBranch('Cedar & Thyme Photo Version');
      const path = `/portal/branches/${branch.id}`;
      await upload(`${path}/photos`, ownerCedar).expect(201);
      await put(
        path,
        ownerCedar,
        branchForm({ phone: '01 111 111', version: branch.version }),
      ).expect(200);
    });

    it('adds, orders and removes photos', async () => {
      const branch = await newBranch('Cedar & Thyme Photos');
      const path = `/portal/branches/${branch.id}/photos`;
      await upload(path, ownerCedar).expect(201);
      const second = await upload(path, ownerCedar).expect(201);
      const [first, last] = (second.body as PortalBranchResponse).photos;

      const ordered = await patch(path, ownerCedar, {
        photoIds: [last!.id, first!.id],
      }).expect(200);
      expect(
        (ordered.body as PortalBranchResponse).photos.map((p) => p.id),
      ).toEqual([last!.id, first!.id]);

      const stored = await prisma.branchPhoto.findFirstOrThrow({
        where: { id: first!.id },
        select: { path: true, restaurantId: true },
      });
      expect(stored.restaurantId).toBe(cedar.id);
      expect(stored.path).toMatch(
        new RegExp(`^restaurants/${cedar.id}/branches/${branch.id}/photos/`),
      );

      await http()
        .delete(`${path}/${first!.id}`)
        .set('Cookie', ownerCedar)
        .expect(200);
      expect(await prisma.branchPhoto.count({ where: { id: first!.id } })).toBe(
        0,
      );
    });

    it('refuses a file that isn’t an image', () =>
      http()
        .post(`/portal/branches/${hamra.id}/photos`)
        .set('Cookie', managerCedar)
        .attach('file', Buffer.from('%PDF-1.4'), 'menu.pdf')
        .expect(400));

    it('archives a branch, refuses edits to it, and restores it', async () => {
      const branch = await newBranch('Cedar & Thyme Archive');
      const archived = await post(
        `/portal/branches/${branch.id}/archive`,
        ownerCedar,
      ).expect(201);
      expect((archived.body as PortalBranchResponse).archived).toBe(true);

      await put(
        `/portal/branches/${branch.id}`,
        ownerCedar,
        branchForm(),
      ).expect(409);
      // Diners no longer see it
      await http().get(`/branches/${branch.id}`).expect(404);

      const restored = await post(
        `/portal/branches/${branch.id}/restore`,
        ownerCedar,
      ).expect(201);
      expect((restored.body as PortalBranchResponse).archived).toBe(false);
    });

    it('refuses to archive a branch that has a manager', () =>
      post(`/portal/branches/${hamra.id}/archive`, ownerCedar).expect(409));
  });

  describe('restaurant settings', () => {
    it('gives the owner the settings', async () => {
      const response = await get('/portal/restaurant', ownerCedar).expect(200);
      expect(response.body).toMatchObject({
        id: cedar.id,
        name: cedar.name,
        cuisine: { slug: expect.any(String) as string },
      });
    });

    it('saves an unchanged name without queuing the branches', async () => {
      embeddings.queueRestaurant.mockClear();
      await patch('/portal/restaurant', ownerCedar, {
        name: cedar.name,
      }).expect(200);
      expect(embeddings.queueRestaurant).not.toHaveBeenCalled();
    });

    it('uploads a logo under the restaurant’s key, then removes it', async () => {
      const before = await prisma.restaurant.findUniqueOrThrow({
        where: { id: cedar.id },
        select: { logoPath: true },
      });
      expect(before.logoPath).toBeNull(); // The seed has no logos

      const uploaded = await upload(
        '/portal/restaurant/logo',
        ownerCedar,
      ).expect(201);
      expect(uploaded.body).toMatchObject({
        logoUrl: expect.any(String) as string,
      });
      const saved = await prisma.restaurant.findUniqueOrThrow({
        where: { id: cedar.id },
        select: { logoPath: true },
      });
      expect(saved.logoPath).toMatch(
        new RegExp(`^restaurants/${cedar.id}/logo/`),
      );

      const removed = await http()
        .delete('/portal/restaurant/logo')
        .set('Cookie', ownerCedar)
        .expect(200);
      expect(removed.body).toMatchObject({ logoUrl: null });
    });

    // If the test above fails halfway, put the seed's empty logo back
    afterAll(async () => {
      const { logoPath } = await prisma.restaurant.findUniqueOrThrow({
        where: { id: cedar.id },
        select: { logoPath: true },
      });
      if (!logoPath) return;
      await prisma.restaurant.update({
        where: { id: cedar.id },
        data: { logoPath: null },
      });
      await storage.deleteObject(logoPath);
    });

    it('refuses an unknown cuisine', () =>
      patch('/portal/restaurant', ownerCedar, {
        cuisineSlug: 'martian',
      }).expect(400));

    it('refuses a cuisine with a null byte', () =>
      patch('/portal/restaurant', ownerCedar, {
        cuisineSlug: 'bad\0',
      }).expect(400));
  });
});
