import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { MembershipRole } from '@repo/db';
import { TENANT_ROLES_KEY } from '../decorators';
import type { AuthenticatedRequest } from './auth.guard';

/**
 * Enforces @TenantRoles: the caller's membership role must be one of those listed.
 * Runs after AuthGuard, which loads the membership, and RolesGuard.
 */
@Injectable()
export class TenantRolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const roles = this.reflector.getAllAndOverride<
      MembershipRole[] | undefined
    >(TENANT_ROLES_KEY, [context.getHandler(), context.getClass()]);

    // Not a restaurant-staff route
    if (!roles) {
      return true;
    }

    const { membership } = context
      .switchToHttp()
      .getRequest<AuthenticatedRequest>();

    if (!membership) {
      throw new ForbiddenException('Only restaurant staff can do this');
    }

    if (roles.length > 0 && !roles.includes(membership.role)) {
      throw new ForbiddenException(
        `Access denied. Required restaurant roles: ${roles.join(', ')}`,
      );
    }

    return true;
  }
}
