import { PrismaClient, Prisma } from '../../src/generated/prisma/client';
import { SEED_ADMIN_EMAIL } from './seedUsers';

// Beirut sample data: 2 claimed restaurants (an owner and a manager each) and
// unclaimed listings, with diners, reviews, favourites and open claims.
// Restaurant and branch names are fictional. Every row of restaurant data gets
// its restaurantId copied from its branch, as the app does.

const SEED_SOURCE = 'seed';

type HoursPreset = 'standard' | 'late' | 'lunchDinner' | 'closedMonday';

interface BranchSeed {
  key: string;
  name: string;
  area: string;
  address: string;
  phone: string;
  price: number; // average price per person, USD
  hours: HoursPreset;
  tags: string[];
  manager?: StaffSeed;
}

interface StaffSeed {
  email: string;
  firstName: string;
  lastName: string;
}

interface RestaurantSeed {
  key: string;
  name: string;
  cuisine: string;
  description: string;
  owner?: StaffSeed; // claimed when set
  branches: BranchSeed[];
}

const RESTAURANTS: RestaurantSeed[] = [
  {
    key: 'cedar-thyme',
    name: 'Cedar & Thyme',
    cuisine: 'lebanese',
    description:
      'Lebanese home cooking: mezze, charcoal grills and manakish baked to order.',
    owner: {
      email: 'owner.cedar@example.com',
      firstName: 'Rami',
      lastName: 'Aoun',
    },
    branches: [
      {
        key: 'cedar-achrafieh',
        name: 'Cedar & Thyme Achrafieh',
        area: 'achrafieh',
        address: 'Sursock Street, Achrafieh',
        phone: '+961 1 200 101',
        price: 22,
        hours: 'standard',
        tags: ['family-friendly', 'outdoor-seating'],
      },
      {
        key: 'cedar-hamra',
        name: 'Cedar & Thyme Hamra',
        area: 'hamra',
        address: 'Hamra Main Street, Hamra',
        phone: '+961 1 200 102',
        price: 18,
        hours: 'standard',
        tags: ['lively', 'family-friendly'],
        manager: {
          email: 'manager.cedar@example.com',
          firstName: 'Lina',
          lastName: 'Fares',
        },
      },
    ],
  },
  {
    key: 'trattoria-sole',
    name: 'Trattoria Sole',
    cuisine: 'italian',
    description:
      'Fresh pasta, wood-fired pizza and a short list of Italian wines.',
    owner: {
      email: 'owner.sole@example.com',
      firstName: 'Marco',
      lastName: 'Haddad',
    },
    branches: [
      {
        key: 'sole-gemmayzeh',
        name: 'Trattoria Sole Gemmayzeh',
        area: 'gemmayzeh',
        address: 'Gouraud Street, Gemmayzeh',
        phone: '+961 1 300 201',
        price: 25,
        hours: 'lunchDinner',
        tags: ['quiet', 'romantic', 'cozy'],
      },
      {
        key: 'sole-verdun',
        name: 'Trattoria Sole Verdun',
        area: 'verdun',
        address: 'Rashid Karameh Street, Verdun',
        phone: '+961 1 300 202',
        price: 32,
        hours: 'lunchDinner',
        tags: ['family-friendly', 'vegan-friendly'],
        manager: {
          email: 'manager.sole@example.com',
          firstName: 'Nour',
          lastName: 'Khalil',
        },
      },
    ],
  },
  {
    key: 'sakura-lane',
    name: 'Sakura Lane',
    cuisine: 'japanese',
    description: 'Sushi counter and ramen bar with a quiet back room.',
    branches: [
      {
        key: 'sakura-mar-mikhael',
        name: 'Sakura Lane',
        area: 'mar-mikhael',
        address: 'Armenia Street, Mar Mikhael',
        phone: '+961 1 400 301',
        price: 35,
        hours: 'closedMonday',
        tags: ['quiet', 'cozy'],
      },
    ],
  },
  {
    key: 'smoke-barrel',
    name: 'Smoke & Barrel',
    cuisine: 'american',
    description: 'Smoked brisket, burgers and live music on weekends.',
    branches: [
      {
        key: 'smoke-badaro',
        name: 'Smoke & Barrel',
        area: 'badaro',
        address: 'Badaro Street, Badaro',
        phone: '+961 1 500 401',
        price: 28,
        hours: 'late',
        tags: ['lively', 'live-music', 'outdoor-seating'],
      },
    ],
  },
  {
    key: 'petit-zinc',
    name: 'Le Petit Zinc',
    cuisine: 'french',
    description: 'A small bistro: steak frites, onion soup and crème brûlée.',
    branches: [
      {
        key: 'zinc-downtown',
        name: 'Le Petit Zinc',
        area: 'downtown',
        address: 'Foch Street, Downtown',
        phone: '+961 1 600 501',
        price: 45,
        hours: 'standard',
        tags: ['romantic', 'quiet'],
      },
    ],
  },
  {
    key: 'bedros-grill',
    name: 'Bedros Grill',
    cuisine: 'armenian',
    description: 'Armenian grills, soujouk and manti from family recipes.',
    branches: [
      {
        key: 'bedros-mar-mikhael',
        name: 'Bedros Grill',
        area: 'mar-mikhael',
        address: 'Pharaon Street, Mar Mikhael',
        phone: '+961 1 700 601',
        price: 20,
        hours: 'closedMonday',
        tags: ['family-friendly', 'lively'],
      },
    ],
  },
  {
    key: 'taco-nido',
    name: 'Taco Nido',
    cuisine: 'mexican',
    description: 'Tacos, burritos and frozen margaritas near the university.',
    branches: [
      {
        key: 'taco-hamra',
        name: 'Taco Nido',
        area: 'hamra',
        address: 'Bliss Street, Hamra',
        phone: '+961 1 800 701',
        price: 15,
        hours: 'late',
        tags: ['lively', 'vegan-friendly'],
      },
    ],
  },
  {
    key: 'masala-corner',
    name: 'Masala Corner',
    cuisine: 'indian',
    description: 'North Indian curries, tandoor breads and vegetarian thalis.',
    branches: [
      {
        key: 'masala-ras-beirut',
        name: 'Masala Corner',
        area: 'ras-beirut',
        address: 'Jeanne d’Arc Street, Ras Beirut',
        phone: '+961 1 900 801',
        price: 19,
        hours: 'standard',
        tags: ['vegan-friendly', 'cozy'],
      },
    ],
  },
  {
    key: 'little-basil',
    name: 'Little Basil',
    cuisine: 'other',
    description: 'Seasonal fusion plates on a rooftop overlooking the port.',
    branches: [
      {
        key: 'basil-downtown',
        name: 'Little Basil',
        area: 'downtown',
        address: 'Weygand Street, Downtown',
        phone: '+961 1 950 901',
        price: 38,
        hours: 'standard',
        tags: ['rooftop', 'romantic', 'pet-friendly'],
      },
    ],
  },
];

const DINERS = [
  {
    email: 'member@example.com',
    firstName: 'Maya',
    lastName: 'Member',
    cuisines: ['lebanese', 'italian', 'japanese'],
  },
  {
    email: 'jad@example.com',
    firstName: 'Jad',
    lastName: 'Mansour',
    cuisines: ['american', 'mexican', 'lebanese'],
  },
  {
    email: 'rita@example.com',
    firstName: 'Rita',
    lastName: 'Saab',
    cuisines: ['french', 'italian', 'indian'],
  },
  {
    email: 'hadi@example.com',
    firstName: 'Hadi',
    lastName: 'Nasr',
    cuisines: ['italian', 'armenian', 'japanese'],
  },
  {
    email: 'yasmine@example.com',
    firstName: 'Yasmine',
    lastName: 'Khoury',
    cuisines: ['italian', 'french', 'lebanese'],
  },
];

interface ReviewSeed {
  branch: string;
  by?: string; // diner email; imported reviews have importedAuthor instead
  importedAuthor?: string;
  rating: number;
  scores?: [number, number, number, number]; // food, service, value, quiet
  body: string;
  daysAgo: number;
  hiddenReason?: string; // hidden by an admin
  deleted?: boolean; // soft-deleted by its author
}

const REVIEWS: ReviewSeed[] = [
  // Trattoria Sole Gemmayzeh: 5 breakdowns, so its scores show
  {
    branch: 'sole-gemmayzeh',
    by: 'member@example.com',
    rating: 5,
    scores: [5, 4, 5, 5],
    body: 'Quiet, candle-lit and the cacio e pepe is perfect. Great value for the quality.',
    daysAgo: 12,
  },
  {
    branch: 'sole-gemmayzeh',
    by: 'jad@example.com',
    rating: 4,
    scores: [4, 4, 4, 5],
    body: 'Calm spot for a date. Pizza crust could be crispier.',
    daysAgo: 25,
  },
  {
    branch: 'sole-gemmayzeh',
    by: 'rita@example.com',
    rating: 5,
    scores: [5, 5, 4, 4],
    body: 'Best tiramisu in Beirut, friendly staff.',
    daysAgo: 40,
  },
  {
    branch: 'sole-gemmayzeh',
    by: 'hadi@example.com',
    rating: 4,
    scores: [4, 3, 5, 5],
    body: 'Under $30 per person and really quiet on weekdays. Service was a bit slow.',
    daysAgo: 55,
  },
  {
    branch: 'sole-gemmayzeh',
    by: 'yasmine@example.com',
    rating: 5,
    scores: [5, 5, 5, 4],
    body: 'Fresh pasta, small menu done well. Booked again.',
    daysAgo: 70,
  },
  {
    branch: 'sole-gemmayzeh',
    importedAuthor: 'Karl M.',
    rating: 4,
    body: 'Lovely little trattoria, good wine list.',
    daysAgo: 160,
  },
  // Trattoria Sole Verdun
  {
    branch: 'sole-verdun',
    by: 'member@example.com',
    rating: 3,
    scores: [4, 2, 3, 3],
    body: 'Good food but we waited 40 minutes on a Saturday.',
    daysAgo: 9,
  },
  {
    branch: 'sole-verdun',
    by: 'rita@example.com',
    rating: 4,
    body: 'Kids loved the pizza, plenty of vegan options.',
    daysAgo: 33,
  },
  {
    branch: 'sole-verdun',
    importedAuthor: 'Mira T.',
    rating: 4,
    body: 'Busy family place, decent prices.',
    daysAgo: 140,
  },
  // Cedar & Thyme
  {
    branch: 'cedar-achrafieh',
    by: 'jad@example.com',
    rating: 5,
    scores: [5, 5, 5, 3],
    body: 'Mezze spread was huge and the terrace is lovely.',
    daysAgo: 6,
  },
  {
    branch: 'cedar-achrafieh',
    by: 'hadi@example.com',
    rating: 4,
    body: 'Solid grills, a bit loud at lunch.',
    daysAgo: 48,
  },
  {
    branch: 'cedar-achrafieh',
    importedAuthor: 'Lara S.',
    rating: 5,
    body: 'Feels like eating at my grandmother’s.',
    daysAgo: 200,
  },
  {
    branch: 'cedar-achrafieh',
    by: 'yasmine@example.com',
    rating: 1,
    body: 'Visit my site for cheap deals!!!',
    daysAgo: 15,
    hiddenReason: 'Spam',
  },
  {
    branch: 'cedar-hamra',
    by: 'member@example.com',
    rating: 4,
    scores: [4, 4, 5, 2],
    body: 'Cheap and cheerful, packed with students.',
    daysAgo: 20,
  },
  {
    branch: 'cedar-hamra',
    by: 'rita@example.com',
    rating: 2,
    scores: [3, 2, 3, 2],
    body: 'Manakish were cold and nobody checked on us.',
    daysAgo: 3,
  },
  {
    branch: 'cedar-hamra',
    by: 'jad@example.com',
    rating: 3,
    body: 'Fine for a quick lunch.',
    daysAgo: 30,
    deleted: true,
  },
  // Unclaimed listings
  {
    branch: 'sakura-mar-mikhael',
    by: 'member@example.com',
    rating: 5,
    scores: [5, 4, 4, 5],
    body: 'The back room is so quiet. Excellent nigiri.',
    daysAgo: 18,
  },
  {
    branch: 'sakura-mar-mikhael',
    importedAuthor: 'Tarek H.',
    rating: 4,
    body: 'Pricey but fresh.',
    daysAgo: 90,
  },
  {
    branch: 'smoke-badaro',
    by: 'jad@example.com',
    rating: 5,
    scores: [5, 4, 4, 1],
    body: 'Brisket is the real deal. Loud band on Friday.',
    daysAgo: 11,
  },
  {
    branch: 'smoke-badaro',
    importedAuthor: 'Celine A.',
    rating: 3,
    body: 'Good burgers, long wait.',
    daysAgo: 75,
  },
  {
    branch: 'zinc-downtown',
    by: 'rita@example.com',
    rating: 4,
    scores: [5, 4, 3, 4],
    body: 'Classic bistro, expensive but worth it for a special night.',
    daysAgo: 27,
  },
  {
    branch: 'bedros-mar-mikhael',
    by: 'hadi@example.com',
    rating: 5,
    body: 'Best manti I have had outside Yerevan.',
    daysAgo: 14,
  },
  {
    branch: 'taco-hamra',
    by: 'jad@example.com',
    rating: 4,
    scores: [4, 4, 5, 2],
    body: 'Great value tacos, open late.',
    daysAgo: 8,
  },
  {
    branch: 'masala-ras-beirut',
    importedAuthor: 'Ali K.',
    rating: 4,
    body: 'Generous thalis, mild unless you ask.',
    daysAgo: 60,
  },
  {
    branch: 'basil-downtown',
    by: 'yasmine@example.com',
    rating: 5,
    scores: [4, 5, 3, 4],
    body: 'Sunset on the rooftop, creative plates.',
    daysAgo: 22,
  },
];

const FAVOURITES: [string, string][] = [
  ['member@example.com', 'sole-gemmayzeh'],
  ['member@example.com', 'sakura-mar-mikhael'],
  ['jad@example.com', 'smoke-badaro'],
  ['rita@example.com', 'zinc-downtown'],
  ['yasmine@example.com', 'basil-downtown'],
];

function hoursFor(preset: HoursPreset) {
  const days = [0, 1, 2, 3, 4, 5, 6];
  switch (preset) {
    case 'standard': // 12:00-23:00 every day
      return days.map((dayOfWeek) => ({
        dayOfWeek,
        opensAt: 720,
        closesAt: 1380,
      }));
    case 'late': // 18:00-02:00, closing after midnight
      return days.map((dayOfWeek) => ({
        dayOfWeek,
        opensAt: 1080,
        closesAt: 1560,
      }));
    case 'lunchDinner': // 12:00-15:30 and 19:00-23:30
      return days.flatMap((dayOfWeek) => [
        { dayOfWeek, opensAt: 720, closesAt: 930 },
        { dayOfWeek, opensAt: 1140, closesAt: 1410 },
      ]);
    case 'closedMonday': // 08:00-22:00, closed on Mondays
      return days
        .filter((dayOfWeek) => dayOfWeek !== 1)
        .map((dayOfWeek) => ({ dayOfWeek, opensAt: 480, closesAt: 1320 }));
  }
}

function mapUrl(name: string, address: string) {
  const query = encodeURIComponent(`${name}, ${address}, Beirut`);
  return `https://www.google.com/maps/search/?api=1&query=${query}`;
}

function daysAgo(days: number) {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000);
}

export async function seedRestaurants(prisma: PrismaClient) {
  console.log('Seeding Beirut restaurants...');

  const alreadySeeded = await prisma.restaurant.count({
    where: { externalSource: SEED_SOURCE },
  });
  if (alreadySeeded > 0) {
    console.log('Restaurants already seeded, skipping.');
    return;
  }

  // All or nothing: a failure halfway must not leave partial data that the
  // "already seeded" check above would then skip on every later run.
  await prisma.$transaction((tx) => seedRestaurantRows(tx), {
    timeout: 60_000,
  });
}

async function seedRestaurantRows(prisma: Prisma.TransactionClient) {
  // Accounts: diners, owners and managers (all MEMBER on the platform)
  const staff = RESTAURANTS.flatMap((r) => [
    ...(r.owner ? [r.owner] : []),
    ...r.branches.flatMap((b) => (b.manager ? [b.manager] : [])),
  ]);
  await prisma.user.createMany({
    data: [...DINERS, ...staff].map(({ email, firstName, lastName }) => ({
      email,
      firstName,
      lastName,
      isConfirmed: true,
      role: 'MEMBER' as const,
    })),
    skipDuplicates: true,
  });

  const users = await prisma.user.findMany({
    select: { id: true, email: true },
  });
  const userId = new Map(users.map((u) => [u.email, u.id]));
  const id = (email: string) => {
    const found = userId.get(email);
    if (!found) throw new Error(`Seed user missing: ${email}`);
    return found;
  };

  const [cuisines, areas, tags] = await Promise.all([
    prisma.cuisine.findMany(),
    prisma.area.findMany(),
    prisma.tag.findMany(),
  ]);
  const bySlug = <T extends { slug: string; id: string }>(rows: T[]) =>
    new Map(rows.map((row) => [row.slug, row.id]));
  const cuisineId = bySlug(cuisines);
  const areaId = bySlug(areas);
  const tagId = bySlug(tags);

  // The seeded admin by email, not "the first SUPER_ADMIN", which could be any
  // admin in a database with several
  const admin = await prisma.user.findFirst({
    where: { email: SEED_ADMIN_EMAIL, role: 'SUPER_ADMIN' },
  });
  if (!admin) {
    throw new Error(
      `Seed admin ${SEED_ADMIN_EMAIL} is missing or is not a SUPER_ADMIN. ` +
        'Reset the local database (npm run db:reset), then seed again.',
    );
  }

  // Branch key -> ids, for reviews and favourites
  const branchIds = new Map<string, { id: string; restaurantId: string }>();

  for (const r of RESTAURANTS) {
    const claimed = Boolean(r.owner);
    const restaurant = await prisma.restaurant.create({
      data: {
        name: r.name,
        description: r.description,
        cuisineId: cuisineId.get(r.cuisine)!,
        claimedAt: claimed ? daysAgo(30) : null,
        externalSource: SEED_SOURCE,
        externalId: r.key,
      },
    });

    for (const b of r.branches) {
      const branch = await prisma.branch.create({
        data: {
          restaurantId: restaurant.id,
          areaId: areaId.get(b.area)!,
          name: b.name,
          address: b.address,
          mapUrl: mapUrl(b.name, b.address),
          phone: b.phone,
          avgPricePerPerson: b.price,
          externalSource: SEED_SOURCE,
          externalId: b.key,
        },
      });
      branchIds.set(b.key, { id: branch.id, restaurantId: restaurant.id });

      await prisma.openingHours.createMany({
        data: hoursFor(b.hours).map((h) => ({
          ...h,
          branchId: branch.id,
          restaurantId: restaurant.id,
        })),
      });

      await prisma.branchTag.createMany({
        data: b.tags.map((slug) => ({
          branchId: branch.id,
          restaurantId: restaurant.id,
          tagId: tagId.get(slug)!,
          source: claimed ? ('OWNER' as const) : ('IMPORT' as const),
        })),
      });

      if (b.manager) {
        await prisma.membership.create({
          data: {
            userId: id(b.manager.email),
            restaurantId: restaurant.id,
            role: 'MANAGER',
            branchId: branch.id,
          },
        });
      }
    }

    if (r.owner) {
      const ownerId = id(r.owner.email);
      await prisma.membership.create({
        data: { userId: ownerId, restaurantId: restaurant.id, role: 'OWNER' },
      });
      // The approved claim that made them the owner
      await prisma.claim.create({
        data: {
          restaurantId: restaurant.id,
          claimantId: ownerId,
          status: 'APPROVED',
          businessName: `${r.name} SARL`,
          registrationNumber: `CR-${r.key.toUpperCase()}`,
          contactPhone: r.branches[0].phone,
          reviewedById: admin.id,
          reviewedAt: daysAgo(30),
        },
      });
    }
  }

  // Open claims for the admin claims queue
  const sakura = await prisma.restaurant.findFirstOrThrow({
    where: { externalSource: SEED_SOURCE, externalId: 'sakura-lane' },
  });
  const zinc = await prisma.restaurant.findFirstOrThrow({
    where: { externalSource: SEED_SOURCE, externalId: 'petit-zinc' },
  });
  await prisma.claim.create({
    data: {
      restaurantId: sakura.id,
      claimantId: id('jad@example.com'),
      businessName: 'Sakura Lane SAL',
      registrationNumber: 'CR-2024-1187',
      contactPhone: '+961 3 111 222',
    },
  });
  await prisma.claim.create({
    data: {
      restaurantId: zinc.id,
      claimantId: id('rita@example.com'),
      status: 'NEEDS_INFO',
      businessName: 'Petit Zinc SARL',
      registrationNumber: 'CR-2019-0442',
      contactPhone: '+961 3 333 444',
      decisionReason: 'Please upload the commercial registration certificate.',
      reviewedById: admin.id,
      reviewedAt: daysAgo(1),
    },
  });

  // Reviews; restaurantId is copied from the branch
  for (const review of REVIEWS) {
    const branch = branchIds.get(review.branch);
    if (!branch) throw new Error(`Seed branch missing: ${review.branch}`);
    const createdAt = daysAgo(review.daysAgo);
    const [foodRating, serviceRating, valueRating, quietRating] =
      review.scores ?? [null, null, null, null];

    await prisma.review.create({
      data: {
        branchId: branch.id,
        restaurantId: branch.restaurantId,
        userId: review.by ? id(review.by) : null,
        source: review.importedAuthor ? 'IMPORT' : 'DINER',
        authorName: review.importedAuthor ?? null,
        externalId: review.importedAuthor
          ? `${review.branch}-${review.daysAgo}`
          : null,
        rating: review.rating,
        foodRating,
        serviceRating,
        valueRating,
        quietRating,
        body: review.body,
        createdAt,
        deletedAt: review.deleted ? daysAgo(review.daysAgo - 1) : null,
        hiddenAt: review.hiddenReason ? daysAgo(review.daysAgo - 1) : null,
        hiddenById: review.hiddenReason ? admin.id : null,
        hiddenReason: review.hiddenReason ?? null,
      },
    });
  }

  // Ratings: recalculated from visible reviews, as on every review write. Only
  // the seed's own branches; any other branch in the database is left alone.
  await prisma.$executeRaw`
    UPDATE "Branch" AS b
    SET "ratingAvg" = s.avg, "ratingCount" = s.cnt
    FROM (
      SELECT "branchId",
             ROUND(AVG("rating")::numeric, 1)::float8 AS avg,
             COUNT(*)::int AS cnt
      FROM "VisibleReview"
      GROUP BY "branchId"
    ) AS s
    WHERE b."id" = s."branchId"
      AND b."externalSource" = ${SEED_SOURCE}`;

  // Diners' favourite cuisines and restaurants
  await prisma.userCuisine.createMany({
    data: DINERS.flatMap((d) =>
      d.cuisines.map((slug) => ({
        userId: id(d.email),
        cuisineId: cuisineId.get(slug)!,
      })),
    ),
    skipDuplicates: true,
  });
  await prisma.favourite.createMany({
    data: FAVOURITES.map(([email, branchKey]) => ({
      userId: id(email),
      branchId: branchIds.get(branchKey)!.id,
    })),
    skipDuplicates: true,
  });

  const branchCount = RESTAURANTS.reduce((n, r) => n + r.branches.length, 0);
  console.log(
    `Restaurants: ${RESTAURANTS.length} (2 claimed), branches: ${branchCount}, reviews: ${REVIEWS.length} seeded.`,
  );
}
