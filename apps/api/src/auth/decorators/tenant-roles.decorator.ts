import { SetMetadata } from '@nestjs/common';
import type { MembershipRole } from '@repo/db';

export const TENANT_ROLES_KEY = 'tenantRoles';

/**
 * Restricts a route to restaurant staff with one of these roles (from their
 * Membership). With no roles listed, any owner or manager may call it.
 * Diners and admins have no membership, so they get a 403.
 *
 * It checks the role only: a manager is kept to their own branch by the data,
 * through `prisma.forTenant(membership)`.
 *
 * @example
 * @TenantRoles('OWNER')
 * @Patch('settings')
 * updateSettings(@CurrentMembership() membership: TenantMembership) { ... }
 *
 * @example
 * @TenantRoles('OWNER', 'MANAGER')
 * @Get('reviews')
 * listReviews(@CurrentMembership() membership: TenantMembership) { ... }
 */
export const TenantRoles = (...roles: MembershipRole[]) =>
  SetMetadata(TENANT_ROLES_KEY, roles);
