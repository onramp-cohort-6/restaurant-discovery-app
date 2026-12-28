import { Logger } from '@nestjs/common';
import { MembershipService } from './membership.service';
import type { PrismaService } from '../database/prisma.service';

describe('MembershipService', () => {
  const findMany = jest.fn();
  const actingAs = jest.fn();
  const service = new MembershipService({
    actingAs,
  } as unknown as PrismaService);

  const owner = {
    id: 'membership-1',
    restaurantId: 'restaurant-1',
    role: 'OWNER',
    branchId: null,
  };

  beforeEach(() => {
    jest.resetAllMocks();
    actingAs.mockReturnValue({ membership: { findMany } });
  });

  it("returns the user's membership", async () => {
    findMany.mockResolvedValue([owner]);

    await expect(service.findForUser('user-1')).resolves.toBe(owner);
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: 'user-1' } }),
    );
    expect(actingAs).toHaveBeenCalledWith({ userId: 'user-1' });
  });

  it('returns null for a diner or an admin', async () => {
    findMany.mockResolvedValue([]);

    await expect(service.findForUser('user-1')).resolves.toBeNull();
  });

  it('refuses restaurant access to a user with two memberships', async () => {
    const logError = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
    findMany.mockResolvedValue([
      owner,
      { ...owner, id: 'membership-2', restaurantId: 'restaurant-2' },
    ]);

    await expect(service.findForUser('user-1')).resolves.toBeNull();
    expect(logError).toHaveBeenCalled();
    logError.mockRestore();
  });
});
