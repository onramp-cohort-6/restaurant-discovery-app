import { ForbiddenException, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { MembershipRole } from '@repo/db';
import { TenantRoles } from '../decorators';
import type { TenantMembership } from '../membership.service';
import { TenantRolesGuard } from './tenant-roles.guard';

describe('TenantRolesGuard', () => {
  const guard = new TenantRolesGuard(new Reflector());

  // Route handlers with and without @TenantRoles
  const openRoute = () => () => undefined;
  const staffRoute = (...roles: MembershipRole[]) => {
    const route = () => undefined;
    TenantRoles(...roles)(route);
    return route;
  };

  const contextFor = (
    route: () => undefined,
    membership: TenantMembership | null,
  ) =>
    ({
      getHandler: () => route,
      getClass: () => class {},
      switchToHttp: () => ({ getRequest: () => ({ membership }) }),
    }) as unknown as ExecutionContext;

  const ownerMembership: TenantMembership = {
    id: 'membership-1',
    restaurantId: 'restaurant-1',
    role: 'OWNER',
    branchId: null,
  };
  const managerMembership: TenantMembership = {
    id: 'membership-2',
    restaurantId: 'restaurant-1',
    role: 'MANAGER',
    branchId: 'branch-1',
  };

  it('lets anyone through a route without @TenantRoles', () => {
    expect(guard.canActivate(contextFor(openRoute(), null))).toBe(true);
  });

  it('lets a listed role through', () => {
    expect(
      guard.canActivate(contextFor(staffRoute('OWNER'), ownerMembership)),
    ).toBe(true);
  });

  it('refuses a role that is not listed', () => {
    expect(() =>
      guard.canActivate(contextFor(staffRoute('OWNER'), managerMembership)),
    ).toThrow(ForbiddenException);
  });

  it('refuses a diner or an admin, who has no membership', () => {
    expect(() =>
      guard.canActivate(contextFor(staffRoute('OWNER', 'MANAGER'), null)),
    ).toThrow(ForbiddenException);
  });

  it('lets any staff through @TenantRoles() with no roles, but nobody else', () => {
    expect(guard.canActivate(contextFor(staffRoute(), managerMembership))).toBe(
      true,
    );
    expect(() => guard.canActivate(contextFor(staffRoute(), null))).toThrow(
      ForbiddenException,
    );
  });
});
