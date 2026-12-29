import type { Prisma } from '@repo/db';
import type { AdminClaimResponse } from '@repo/contracts';
import { fullName, personNameSelect } from '../common/person-name';
import { OPEN_CLAIM_STATUSES } from './claims.constants';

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
  updatedAt: true,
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
      _count: {
        select: { claims: { where: { status: { in: OPEN_CLAIM_STATUSES } } } },
      },
    },
  },
  claimant: { select: { id: true, ...personNameSelect, email: true } },
} satisfies Prisma.ClaimSelect;

type AdminClaimRow = Prisma.ClaimGetPayload<{
  select: typeof adminClaimSelect;
}>;

export function toAdminClaimResponse(claim: AdminClaimRow): AdminClaimResponse {
  const { _count, ...restaurant } = claim.restaurant;
  const { id, email } = claim.claimant;
  // The count includes this claim while it is still open
  const isOpen = OPEN_CLAIM_STATUSES.includes(claim.status);
  return {
    ...claim,
    claimant: { id, name: fullName(claim.claimant), email },
    restaurant,
    competingClaims: _count.claims - (isOpen ? 1 : 0),
  };
}
