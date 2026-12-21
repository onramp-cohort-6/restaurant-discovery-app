import { ForbiddenException, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { User, UserRole } from '@repo/db';
import { Roles } from '../decorators';
import { RolesGuard } from './roles.guard';

describe('RolesGuard', () => {
  const guard = new RolesGuard(new Reflector());

  // Route handlers with and without @Roles
  const openRoute = () => () => undefined;
  const rolesRoute = (...roles: UserRole[]) => {
    const route = () => undefined;
    Roles(...roles)(route);
    return route;
  };

  const contextFor = (route: () => undefined, user?: Pick<User, 'role'>) =>
    ({
      getHandler: () => route,
      getClass: () => class {},
      switchToHttp: () => ({ getRequest: () => ({ user }) }),
    }) as unknown as ExecutionContext;

  it('lets any signed-in user through a route without @Roles', () => {
    expect(guard.canActivate(contextFor(openRoute(), { role: 'MEMBER' }))).toBe(
      true,
    );
  });

  it('lets a listed platform role through', () => {
    expect(
      guard.canActivate(
        contextFor(rolesRoute('SUPER_ADMIN'), { role: 'SUPER_ADMIN' }),
      ),
    ).toBe(true);
  });

  it('refuses a platform role that is not listed', () => {
    expect(() =>
      guard.canActivate(
        contextFor(rolesRoute('SUPER_ADMIN'), { role: 'MEMBER' }),
      ),
    ).toThrow(ForbiddenException);
  });
});
