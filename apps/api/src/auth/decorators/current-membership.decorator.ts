import {
  createParamDecorator,
  ExecutionContext,
  ForbiddenException,
} from '@nestjs/common';
import type { AuthenticatedRequest } from '../guards/auth.guard';
import type { TenantMembership } from '../membership.service';

/**
 * The caller's membership (restaurant, role and, for a manager, branch), loaded
 * by the AuthGuard. Answers 403 when the caller has none, so a route that takes
 * it is staff-only even without @TenantRoles.
 *
 * @example
 * @TenantRoles('OWNER', 'MANAGER')
 * @Get('branches')
 * listBranches(@CurrentMembership() membership: TenantMembership) {
 *   return this.prisma.forTenant(membership).branch.findMany();
 * }
 */
export const CurrentMembership = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): TenantMembership => {
    const request = ctx.switchToHttp().getRequest<AuthenticatedRequest>();

    if (!request.membership) {
      throw new ForbiddenException('Only restaurant staff can do this');
    }

    return request.membership;
  },
);
