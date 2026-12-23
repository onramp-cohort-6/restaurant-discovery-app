import { createHash } from 'node:crypto';
import type { Prisma } from '@repo/db';

/** What the branch editor saves, read to work out its version */
export const branchVersionSelect = {
  name: true,
  address: true,
  phone: true,
  mapUrl: true,
  avgPricePerPerson: true,
  area: { select: { slug: true } },
  openingHours: { select: { dayOfWeek: true, opensAt: true, closesAt: true } },
  tags: {
    where: { active: true },
    select: { tag: { select: { slug: true } } },
  },
} satisfies Prisma.BranchSelect;

export type VersionedBranch = Prisma.BranchGetPayload<{
  select: typeof branchVersionSelect;
}>;

/**
 * A short hash of what the editor saves: the details, the week of hours and
 * the active tags, in a fixed order. It changes when any of them does, and
 * not for a photo, a rating or a review, so only a save that would undo
 * someone else's change is refused.
 */
export function branchVersion(branch: VersionedBranch): string {
  const hours = branch.openingHours
    .map((h) => [h.dayOfWeek, h.opensAt, h.closesAt])
    .sort((a, b) => a[0]! - b[0]! || a[1]! - b[1]! || a[2]! - b[2]!);
  const tags = branch.tags.map(({ tag }) => tag.slug).sort();
  const state = [
    branch.name,
    branch.area.slug,
    branch.address,
    branch.phone,
    branch.mapUrl,
    branch.avgPricePerPerson,
    hours,
    tags,
  ];
  return createHash('sha256')
    .update(JSON.stringify(state))
    .digest('base64url')
    .slice(0, 22);
}
