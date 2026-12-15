import { randomUUID } from 'node:crypto';
import { BadRequestException } from '@nestjs/common';
import type { UploadKind } from '@repo/contracts';

/**
 * Who an uploaded file belongs to; `kind` picks its limits in UPLOAD_LIMITS.
 */
type Target<K extends UploadKind, Ids> = { kind: K } & Ids;

/**
 * The key is built only from these IDs and a fresh UUID, never from the
 * uploader's filename, so it can't be guessed, collide, or escape its owner's
 * prefix.
 */
export type UploadTarget =
  | Target<'claimDocument', { claimId: string }>
  | Target<'branchPhoto', { restaurantId: string; branchId: string }>
  | Target<'restaurantLogo', { restaurantId: string }>;

// Our IDs are UUIDs (`@default(uuid())`). Anything else could smuggle `/` or
// `..` into the key, so refuse it rather than escape it. A 400, not a 500:
// the ID can come from a route parameter.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function id(value: string, name: string): string {
  if (!UUID.test(value)) {
    throw new BadRequestException(`${name} must be a UUID.`);
  }
  return value.toLowerCase();
}

export function buildObjectKey(target: UploadTarget): string {
  const file = randomUUID();
  switch (target.kind) {
    case 'claimDocument':
      return `claims/${id(target.claimId, 'claimId')}/documents/${file}`;
    case 'branchPhoto':
      return `restaurants/${id(target.restaurantId, 'restaurantId')}/branches/${id(target.branchId, 'branchId')}/photos/${file}`;
    case 'restaurantLogo':
      return `restaurants/${id(target.restaurantId, 'restaurantId')}/logo/${file}`;
  }
}
