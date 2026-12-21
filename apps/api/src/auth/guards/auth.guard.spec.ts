import { UnauthorizedException, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthGuard, type AuthenticatedRequest } from './auth.guard';
import { SESSION_COOKIE_NAME } from '../session.constants';
import type { SessionService } from '../session.service';
import type { MembershipService } from '../membership.service';

describe('AuthGuard', () => {
  const validateSession = jest.fn();
  const deleteSession = jest.fn();
  const findForUser = jest.fn();
  const clearCookie = jest.fn();
  const guard = new AuthGuard(
    new Reflector(),
    { validateSession, deleteSession } as unknown as SessionService,
    { findForUser } as unknown as MembershipService,
  );

  const contextFor = (request: Partial<AuthenticatedRequest>) =>
    ({
      getHandler: () => () => undefined,
      getClass: () => class {},
      switchToHttp: () => ({
        getRequest: () => request,
        getResponse: () => ({ clearCookie }),
      }),
    }) as unknown as ExecutionContext;

  beforeEach(() => jest.resetAllMocks());

  it('rejects requests without a session cookie', async () => {
    await expect(
      guard.canActivate(contextFor({ cookies: {} })),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(clearCookie).not.toHaveBeenCalled();
  });

  it('clears the cookie when the session is no longer valid', async () => {
    validateSession.mockResolvedValue(null);

    await expect(
      guard.canActivate(
        contextFor({ cookies: { [SESSION_COOKIE_NAME]: 'stale' } }),
      ),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(clearCookie).toHaveBeenCalledWith(
      SESSION_COOKIE_NAME,
      expect.objectContaining({ path: '/' }),
    );
  });

  it('keeps the cookie when validation fails unexpectedly', async () => {
    validateSession.mockRejectedValue(new Error('Redis is down'));

    await expect(
      guard.canActivate(
        contextFor({ cookies: { [SESSION_COOKIE_NAME]: 'valid' } }),
      ),
    ).rejects.toThrow('Redis is down');
    expect(clearCookie).not.toHaveBeenCalled();
  });

  it('rejects a suspended user, ends the session and clears the cookie', async () => {
    validateSession.mockResolvedValue({
      id: 'user-1',
      suspendedAt: new Date(),
    });

    await expect(
      guard.canActivate(
        contextFor({ cookies: { [SESSION_COOKIE_NAME]: 'valid' } }),
      ),
    ).rejects.toThrow('This account is suspended');
    expect(deleteSession).toHaveBeenCalledWith('valid');
    expect(clearCookie).toHaveBeenCalledWith(
      SESSION_COOKIE_NAME,
      expect.objectContaining({ path: '/' }),
    );
    expect(findForUser).not.toHaveBeenCalled();
  });

  // The next request then tries again, instead of leaving a session nobody can end
  it("keeps a suspended user's cookie when the session can't be ended", async () => {
    validateSession.mockResolvedValue({
      id: 'user-1',
      suspendedAt: new Date(),
    });
    deleteSession.mockRejectedValue(new Error('Redis is down'));

    await expect(
      guard.canActivate(
        contextFor({ cookies: { [SESSION_COOKIE_NAME]: 'valid' } }),
      ),
    ).rejects.toThrow('Redis is down');
    expect(clearCookie).not.toHaveBeenCalled();
  });

  it('attaches the user, session and membership to the request', async () => {
    const user = { id: 'user-1', suspendedAt: null };
    const membership = {
      id: 'membership-1',
      restaurantId: 'restaurant-1',
      role: 'MANAGER',
      branchId: 'branch-1',
    };
    validateSession.mockResolvedValue(user);
    findForUser.mockResolvedValue(membership);
    const request: Partial<AuthenticatedRequest> = {
      cookies: { [SESSION_COOKIE_NAME]: 'valid' },
    };

    await expect(guard.canActivate(contextFor(request))).resolves.toBe(true);
    expect(request.user).toBe(user);
    expect(request.sessionId).toBe('valid');
    expect(findForUser).toHaveBeenCalledWith('user-1');
    expect(request.membership).toBe(membership);
    expect(deleteSession).not.toHaveBeenCalled();
  });
});
