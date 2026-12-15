import type { Prisma } from '@repo/db';
import type { BranchCard } from '@repo/contracts';

// What a branch card needs, for browse results and the restaurant page
export const branchCardSelect = {
  id: true,
  name: true,
  avgPricePerPerson: true,
  ratingAvg: true,
  ratingCount: true,
  restaurant: {
    select: {
      id: true,
      name: true,
      cuisine: { select: { slug: true, name: true } },
    },
  },
  area: { select: { slug: true, name: true, city: true } },
  tags: {
    where: { active: true }, // Tags the owner removed don't show
    select: { tag: { select: { slug: true, name: true } } },
    orderBy: { tag: { name: 'asc' } },
  },
} satisfies Prisma.BranchSelect;

export type BranchCardRow = Prisma.BranchGetPayload<{
  select: typeof branchCardSelect;
}>;

export function toBranchCard(
  branch: BranchCardRow,
  openUntil: number | null,
): BranchCard {
  const { restaurant } = branch;
  return {
    id: branch.id,
    name: branch.name,
    restaurant: { id: restaurant.id, name: restaurant.name },
    cuisine: restaurant.cuisine,
    area: branch.area,
    avgPricePerPerson: branch.avgPricePerPerson,
    ratingAvg: branch.ratingAvg,
    ratingCount: branch.ratingCount,
    tags: branch.tags.map(({ tag }) => tag),
    openUntil,
  };
}

// Opening hours in the order the branch page lists them
export const openingHoursSelect = {
  select: { dayOfWeek: true, opensAt: true, closesAt: true },
  orderBy: [{ dayOfWeek: 'asc' }, { opensAt: 'asc' }],
} satisfies Prisma.Branch$openingHoursArgs;
