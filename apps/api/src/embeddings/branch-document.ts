import type { Prisma } from '@repo/db';

// Only what the public branch page shows: diner search compares branches
// across restaurants, so nothing private may go into a branch's vector.
// Opening hours stay out on purpose: SQL filters "open now".
export const branchDocumentSelect = {
  name: true,
  avgPricePerPerson: true,
  archivedAt: true,
  area: { select: { name: true, city: true } },
  restaurant: {
    select: {
      name: true,
      description: true,
      cuisine: { select: { name: true } },
    },
  },
  tags: {
    where: { active: true },
    select: { tag: { select: { name: true } } },
    orderBy: { tag: { name: 'asc' } },
  },
  reviewSummary: {
    select: { headline: true, loved: true, watchOut: true },
  },
} satisfies Prisma.BranchSelect;

export type BranchDocumentRow = Prisma.BranchGetPayload<{
  select: typeof branchDocumentSelect;
}>;

/**
 * The text a branch's vector is made from. Changing it changes every hash, so
 * the next run re-embeds each branch once.
 */
export function buildBranchDocument(branch: BranchDocumentRow): string {
  const { restaurant, area, reviewSummary } = branch;
  const tags = branch.tags.map(({ tag }) => tag.name);

  return [
    `${branch.name} (${restaurant.name})`,
    `${restaurant.cuisine.name} restaurant in ${area.name}, ${area.city}`,
    branch.avgPricePerPerson !== null &&
      `About ${branch.avgPricePerPerson} USD per person`,
    tags.length > 0 && `Ambiance and amenities: ${tags.join(', ')}`,
    restaurant.description,
    reviewSummary && `What diners say: ${reviewSummary.headline}`,
    reviewSummary?.loved.length && `Loved: ${reviewSummary.loved.join('; ')}`,
    reviewSummary?.watchOut.length &&
      `Watch out for: ${reviewSummary.watchOut.join('; ')}`,
  ]
    .filter((line): line is string => typeof line === 'string' && line !== '')
    .join('\n');
}
