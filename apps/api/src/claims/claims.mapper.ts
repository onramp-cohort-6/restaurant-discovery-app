import type { Prisma } from '@repo/db';
import type { AdminClaimResponse } from '@repo/contracts';

// Never select ClaimDocument.path: the object key stays on the server
export const claimSelect = {
  id: true,
  status: true,
  restaurant: { select: { id: true, name: true } },
  businessName: true,
  registrationNumber: true,
  contactPhone: true,
  decisionReason: true,
  reviewedAt: true,
  createdAt: true,
  documents: {
    select: {
      id: true,
      originalName: true,
      mimeType: true,
      sizeBytes: true,
      createdAt: true,
    },
    orderBy: { createdAt: 'asc' },
  },
} satisfies Prisma.ClaimSelect;

export const adminClaimSelect = {
  ...claimSelect,
  restaurant: {
    select: {
      id: true,
      name: true,
      claimedAt: true,
      claims: {
        where: { status: { in: ['PENDING', 'NEEDS_INFO'] } },
        select: { id: true },
      },
    },
  },
  claimant: { select: { id: true, name: true, email: true } },
} satisfies Prisma.ClaimSelect;

type AdminClaimRow = Prisma.ClaimGetPayload<{
  select: typeof adminClaimSelect;
}>;

export function toAdminClaimResponse(claim: AdminClaimRow): AdminClaimResponse {
  const { claims, ...restaurant } = claim.restaurant;
  return {
    ...claim,
    restaurant,
    competingClaims: claims.filter((other) => other.id !== claim.id).length,
  };
}
