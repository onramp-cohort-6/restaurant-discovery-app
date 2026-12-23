import { Prisma, PrismaClient } from '../../src/generated/prisma/client';
import type {
  ImportBranch,
  ImportFile,
  ImportRestaurant,
  ImportReview,
} from './import-file';
import { diff, planTags, runStatus, sortedHours, type Changes } from './plan';

type Tx = Prisma.TransactionClient;

interface Item {
  entity: 'RESTAURANT' | 'BRANCH' | 'REVIEW';
  externalId: string;
  action: 'CREATED' | 'UPDATED' | 'SKIPPED_CLAIMED' | 'FAILED';
  restaurantId: string | null;
  changes?: Changes;
  error?: string;
}

interface Context {
  source: string;
  now: number;
  cuisines: Map<string, string>; // slug -> id
  areas: Map<string, string>;
  tags: Map<string, string>;
}

export interface ImportSummary {
  runId: string;
  status: 'SUCCEEDED' | 'PARTIAL' | 'FAILED';
  counts: Record<Item['action'], Record<Item['entity'], number>>;
  failures: { externalId: string; error: string }[];
}

const DAY_MS = 24 * 60 * 60 * 1000;

function idOf(map: Map<string, string>, kind: string, slug: string) {
  const id = map.get(slug);
  if (!id)
    throw new Error(
      `Unknown ${kind} "${slug}": it isn't in the catalogue seed`,
    );
  return id;
}

/**
 * Imports every restaurant in the file and logs the run. Each restaurant is one
 * transaction: if it fails, only it is rolled back and logged FAILED, and the run
 * carries on. A claimed restaurant is left alone (the owner's edits win).
 */
export async function importRestaurants(
  prisma: PrismaClient,
  file: ImportFile,
  triggeredById: string | null = null,
): Promise<ImportSummary> {
  const slugs = async (rows: Promise<{ id: string; slug: string }[]>) =>
    new Map((await rows).map((r) => [r.slug, r.id]));
  const select = { select: { id: true, slug: true } };
  const ctx: Context = {
    source: file.externalSource,
    now: Date.now(),
    cuisines: await slugs(prisma.cuisine.findMany(select)),
    areas: await slugs(prisma.area.findMany(select)),
    tags: await slugs(prisma.tag.findMany(select)),
  };

  const run = await prisma.importRun.create({
    data: { source: file.externalSource, triggeredById },
  });
  const all: Item[] = [];
  let failedRestaurants = 0;

  try {
    for (const r of file.restaurants) {
      let items: Item[];
      try {
        items = await prisma.$transaction(
          async (tx) => {
            const touched = await importRestaurant(tx, ctx, r);
            if (touched.length) {
              await tx.importItem.createMany({
                data: touched.map((i) => ({
                  ...i,
                  changes: i.changes as Prisma.InputJsonValue | undefined,
                  importRunId: run.id,
                })),
              });
            }
            return touched;
          },
          { timeout: 30_000 },
        );
      } catch (error) {
        failedRestaurants += 1;
        const failed: Item = {
          entity: 'RESTAURANT',
          externalId: r.externalId,
          action: 'FAILED',
          restaurantId: null,
          error: (error instanceof Error ? error.message : String(error)).slice(
            0,
            1000,
          ),
        };
        await prisma.importItem.create({
          data: { ...failed, changes: undefined, importRunId: run.id },
        });
        items = [failed];
      }
      all.push(...items);
    }
  } catch (error) {
    // The database went away mid-run: close the run as FAILED if it still can
    await prisma.importRun
      .update({
        where: { id: run.id },
        data: { status: 'FAILED', finishedAt: new Date() },
      })
      .catch(() => undefined);
    throw error;
  }

  const count = (action: Item['action']) =>
    all.filter((i) => i.action === action).length;
  const status = runStatus(file.restaurants.length, failedRestaurants);
  await prisma.importRun.update({
    where: { id: run.id },
    data: {
      status,
      finishedAt: new Date(),
      createdCount: count('CREATED'),
      updatedCount: count('UPDATED'),
      skippedCount: count('SKIPPED_CLAIMED'),
      failedCount: count('FAILED'),
    },
  });

  const counts = {} as ImportSummary['counts'];
  for (const action of [
    'CREATED',
    'UPDATED',
    'SKIPPED_CLAIMED',
    'FAILED',
  ] as const) {
    counts[action] = { RESTAURANT: 0, BRANCH: 0, REVIEW: 0 };
  }
  all.forEach((i) => (counts[i.action][i.entity] += 1));
  return {
    runId: run.id,
    status,
    counts,
    failures: all
      .filter((i) => i.action === 'FAILED')
      .map((i) => ({ externalId: i.externalId, error: i.error ?? '' })),
  };
}

async function importRestaurant(tx: Tx, ctx: Context, r: ImportRestaurant) {
  const items: Item[] = [];
  const key = { externalSource: ctx.source, externalId: r.externalId };
  const found = await tx.restaurant.findUnique({
    where: { externalSource_externalId: key },
    select: { id: true },
  });

  let restaurantId: string;
  if (found) {
    // Lock the restaurant first, as claim approval does, so it can't be claimed
    // while this transaction changes it. NO KEY UPDATE, not UPDATE: a new
    // review's foreign-key check takes KEY SHARE on this row while holding its
    // branch, and UPDATE would make the two wait on each other (a deadlock).
    const [locked] = await tx.$queryRaw<{ claimedAt: Date | null }[]>`
      SELECT "claimedAt" FROM "Restaurant" WHERE "id" = ${found.id} FOR NO KEY UPDATE`;
    if (locked?.claimedAt) {
      return [
        {
          entity: 'RESTAURANT',
          externalId: r.externalId,
          action: 'SKIPPED_CLAIMED',
          restaurantId: found.id,
        } satisfies Item,
      ];
    }
    restaurantId = found.id;
    const current = await tx.restaurant.findUniqueOrThrow({
      where: { id: restaurantId },
      select: {
        name: true,
        description: true,
        cuisine: { select: { slug: true } },
      },
    });
    const changes = diff(
      {
        name: current.name,
        description: current.description,
        cuisine: current.cuisine.slug,
      },
      { name: r.name, description: r.description, cuisine: r.cuisine },
    );
    if (changes) {
      await tx.restaurant.update({
        where: { id: restaurantId },
        data: {
          name: r.name,
          description: r.description,
          cuisineId: idOf(ctx.cuisines, 'cuisine', r.cuisine),
        },
      });
      items.push({
        entity: 'RESTAURANT',
        externalId: r.externalId,
        action: 'UPDATED',
        restaurantId,
        changes,
      });
    }
  } else {
    const created = await tx.restaurant.create({
      data: {
        ...key,
        name: r.name,
        description: r.description,
        cuisineId: idOf(ctx.cuisines, 'cuisine', r.cuisine),
      },
    });
    restaurantId = created.id;
    items.push({
      entity: 'RESTAURANT',
      externalId: r.externalId,
      action: 'CREATED',
      restaurantId,
    });
  }

  for (const b of r.branches) {
    items.push(...(await importBranch(tx, ctx, restaurantId, b)));
  }
  return items;
}

async function importBranch(
  tx: Tx,
  ctx: Context,
  restaurantId: string,
  b: ImportBranch,
) {
  const items: Item[] = [];
  const key = { externalSource: ctx.source, externalId: b.externalId };
  const fields = {
    name: b.name,
    areaId: idOf(ctx.areas, 'area', b.area),
    mapUrl: b.mapUrl,
    phone: b.phone,
    avgPricePerPerson: b.avgPricePerPerson,
  };
  const tagIds = b.tags.map((slug) => idOf(ctx.tags, 'tag', slug));
  const hours = sortedHours(b.openingHours);

  const found = await tx.branch.findUnique({
    where: { externalSource_externalId: key },
    select: { id: true, restaurantId: true },
  });
  if (found && found.restaurantId !== restaurantId) {
    // restaurantId never changes, so a branch can't move to another restaurant
    throw new Error(`Branch ${b.externalId} belongs to another restaurant`);
  }

  let branchId: string;
  if (found) {
    branchId = found.id;
    // Every review write locks the branch row before any other change
    await tx.$queryRaw`
      SELECT "id" FROM "Branch"
      WHERE "id" = ${branchId} AND "restaurantId" = ${restaurantId} FOR UPDATE`;
    const current = await tx.branch.findUniqueOrThrow({
      where: { id: branchId },
      select: {
        name: true,
        mapUrl: true,
        phone: true,
        avgPricePerPerson: true,
        area: { select: { slug: true } },
        openingHours: {
          select: { dayOfWeek: true, opensAt: true, closesAt: true },
        },
        tags: {
          select: {
            id: true,
            tagId: true,
            source: true,
            active: true,
            tag: { select: { slug: true } },
          },
        },
      },
    });

    const tagPlan = planTags(current.tags, tagIds);
    const slugOf = new Map([...ctx.tags].map(([slug, id]) => [id, slug]));
    const activeSlugs = current.tags
      .filter((t) => t.active)
      .map((t) => t.tag.slug);
    const removed = new Set(
      current.tags
        .filter((t) => tagPlan.remove.includes(t.id))
        .map((t) => t.tag.slug),
    );
    const changes = diff(
      {
        name: current.name,
        area: current.area.slug,
        mapUrl: current.mapUrl,
        phone: current.phone,
        avgPricePerPerson: current.avgPricePerPerson,
        openingHours: sortedHours(current.openingHours),
        tags: [...activeSlugs].sort(),
      },
      {
        name: b.name,
        area: b.area,
        mapUrl: b.mapUrl,
        phone: b.phone,
        avgPricePerPerson: b.avgPricePerPerson,
        openingHours: hours,
        tags: [
          ...activeSlugs.filter((s) => !removed.has(s)),
          ...tagPlan.add.map((id) => slugOf.get(id)!),
        ].sort(),
      },
    );

    if (changes) {
      await tx.branch.update({ where: { id: branchId }, data: fields });
      if (changes.openingHours) {
        await tx.openingHours.deleteMany({ where: { branchId, restaurantId } });
        await tx.openingHours.createMany({
          data: hours.map((h) => ({ ...h, branchId, restaurantId })),
        });
      }
      if (tagPlan.remove.length) {
        await tx.branchTag.deleteMany({
          where: { id: { in: tagPlan.remove }, restaurantId },
        });
      }
      if (tagPlan.add.length) {
        await tx.branchTag.createMany({
          data: tagPlan.add.map((tagId) => ({
            branchId,
            restaurantId,
            tagId,
            source: 'IMPORT' as const,
          })),
        });
      }
      items.push({
        entity: 'BRANCH',
        externalId: b.externalId,
        action: 'UPDATED',
        restaurantId,
        changes,
      });
    }
  } else {
    const created = await tx.branch.create({
      data: { ...key, ...fields, restaurantId },
    });
    branchId = created.id;
    await tx.openingHours.createMany({
      data: hours.map((h) => ({ ...h, branchId, restaurantId })),
    });
    await tx.branchTag.createMany({
      data: tagIds.map((tagId) => ({
        branchId,
        restaurantId,
        tagId,
        source: 'IMPORT' as const,
      })),
    });
    items.push({
      entity: 'BRANCH',
      externalId: b.externalId,
      action: 'CREATED',
      restaurantId,
    });
  }

  items.push(
    ...(await importReviews(tx, ctx, restaurantId, branchId, b.reviews)),
  );
  return items;
}

async function importReviews(
  tx: Tx,
  ctx: Context,
  restaurantId: string,
  branchId: string,
  reviews: ImportReview[],
) {
  const items: Item[] = [];
  const existing = new Map(
    (
      await tx.review.findMany({
        where: {
          source: 'IMPORT',
          externalId: { in: reviews.map((v) => v.externalId) },
        },
        select: {
          id: true,
          branchId: true,
          externalId: true,
          authorName: true,
          rating: true,
          foodRating: true,
          serviceRating: true,
          valueRating: true,
          quietRating: true,
          body: true,
        },
      })
    ).map((v) => [v.externalId!, v]),
  );

  const edited: string[] = [];
  for (const v of reviews) {
    const fields = {
      authorName: v.authorName,
      rating: v.rating,
      foodRating: v.foodRating,
      serviceRating: v.serviceRating,
      valueRating: v.valueRating,
      quietRating: v.quietRating,
      body: v.body,
    };
    const current = existing.get(v.externalId);
    if (!current) {
      await tx.review.create({
        data: {
          ...fields,
          branchId,
          restaurantId,
          source: 'IMPORT',
          externalId: v.externalId,
          // Set once: a later import keeps the date the review first got
          createdAt: new Date(ctx.now - v.daysAgo * DAY_MS),
        },
      });
      items.push({
        entity: 'REVIEW',
        externalId: v.externalId,
        action: 'CREATED',
        restaurantId,
      });
      continue;
    }
    if (current.branchId !== branchId) {
      throw new Error(`Review ${v.externalId} belongs to another branch`);
    }
    const changes = diff(
      {
        authorName: current.authorName,
        rating: current.rating,
        foodRating: current.foodRating,
        serviceRating: current.serviceRating,
        valueRating: current.valueRating,
        quietRating: current.quietRating,
        body: current.body,
      },
      fields,
    );
    if (changes) {
      await tx.review.update({ where: { id: current.id }, data: fields });
      edited.push(current.id);
      items.push({
        entity: 'REVIEW',
        externalId: v.externalId,
        action: 'UPDATED',
        restaurantId,
        changes,
      });
    }
  }

  if (items.length) {
    // As on any review write: no summary or vector built from the old reviews
    // stays, and the rating is recalculated from the visible reviews
    await tx.reviewSummary.deleteMany({ where: { branchId, restaurantId } });
    await tx.branchEmbedding.deleteMany({ where: { branchId, restaurantId } });
    if (edited.length) {
      await tx.reviewMention.deleteMany({
        where: { reviewId: { in: edited }, restaurantId },
      });
      await tx.reviewEmbedding.deleteMany({
        where: { reviewId: { in: edited }, restaurantId },
      });
    }
    await tx.$executeRaw`
      UPDATE "Branch" AS b
      SET "ratingAvg" = s.avg, "ratingCount" = s.cnt
      FROM (
        SELECT ROUND(AVG("rating")::numeric, 1)::float8 AS avg, COUNT(*)::int AS cnt
        FROM "VisibleReview"
        WHERE "branchId" = ${branchId} AND "restaurantId" = ${restaurantId}
      ) AS s
      WHERE b."id" = ${branchId} AND b."restaurantId" = ${restaurantId}`;
  }
  return items;
}
