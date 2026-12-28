import type { MembershipRole, TagSource } from '@repo/db';
import type { TenantScope } from '../database/tenant-scope';

/**
 * Who edits a restaurant, and how much of it they reach. The caller's
 * membership is one; an admin has none and gets `adminScope()`.
 */
export interface EditorScope extends TenantScope {
  role: MembershipRole | 'ADMIN';
}

/** An admin reaches the whole restaurant they name, as its owner does */
export const adminScope = (restaurantId: string): EditorScope => ({
  restaurantId,
  branchId: null,
  role: 'ADMIN',
});

/** Where a tag they add comes from */
export const tagSourceOf = ({ role }: EditorScope): TagSource =>
  role === 'ADMIN' ? 'ADMIN' : 'OWNER';
