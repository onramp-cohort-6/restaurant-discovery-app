import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaService } from '../database/prisma.service';
import { BRANCH_NOT_FOUND } from './editable-branch';
import {
  ACCOUNT_IS_ADMIN,
  ACCOUNT_SUSPENDED,
  ALREADY_ON_STAFF,
  HAS_OPEN_CLAIM,
  NO_ACCOUNT,
  OWNER_FIXED,
  PortalStaffService,
  STAFF_BRANCH_ARCHIVED,
  STAFF_NOT_FOUND,
  WORKS_ELSEWHERE,
} from './portal-staff.service';

describe('PortalStaffService', () => {
  let service: PortalStaffService;
  const owner = {
    id: 'membership-1',
    restaurantId: 'restaurant-1',
    role: 'OWNER' as const,
    branchId: null,
  };
  // The tenant client: the list and removing
  const db = {
    membership: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      deleteMany: jest.fn(),
    },
  };
  // actingAs(): adding and moving, which need locks
  const prisma = {
    forTenant: jest.fn(),
    actingAs: jest.fn(),
    $transaction: jest.fn(),
    $queryRaw: jest.fn(),
    branch: { findFirst: jest.fn() },
    user: { findUnique: jest.fn() },
    membership: {
      findFirst: jest.fn(),
      create: jest.fn(),
      updateMany: jest.fn(),
    },
    claim: { findFirst: jest.fn() },
  };

  // The account as the lock reads it
  let account: { role: string; suspendedAt: Date | null } | undefined;
  // What has_membership() answers, across all restaurants
  let worksSomewhere: boolean;
  // What the transaction did, in order
  let steps: string[];

  const person = { email: 'rita@example.com', branchId: 'branch-1' };

  beforeEach(async () => {
    jest.resetAllMocks();
    account = { role: 'MEMBER', suspendedAt: null };
    worksSomewhere = false;
    steps = [];
    prisma.forTenant.mockReturnValue(db);
    prisma.actingAs.mockReturnValue(prisma);
    prisma.$transaction.mockImplementation(
      (run: (tx: typeof prisma) => unknown) => run(prisma),
    );
    prisma.$queryRaw.mockImplementation((sql: TemplateStringsArray) => {
      if (sql.join('').includes('has_membership')) {
        steps.push('check other restaurants');
        return Promise.resolve([{ found: worksSomewhere }]);
      }
      // FOR UPDATE would deadlock with a review write's foreign-key checks
      expect(sql.join('?')).toMatch(/ FOR NO KEY UPDATE$/);
      const table = sql.join('').includes('"Restaurant"')
        ? 'restaurant'
        : 'user';
      steps.push(`lock ${table}`);
      return Promise.resolve(table === 'user' && account ? [account] : []);
    });
    prisma.branch.findFirst.mockImplementation(() => {
      steps.push('check branch');
      return Promise.resolve({ archivedAt: null });
    });
    prisma.user.findUnique.mockResolvedValue({ id: 'user-1' });
    prisma.membership.findFirst.mockImplementation(() => {
      steps.push('check membership');
      return Promise.resolve(null);
    });
    prisma.claim.findFirst.mockImplementation(() => {
      steps.push('check claim');
      return Promise.resolve(null);
    });
    prisma.membership.updateMany.mockResolvedValue({ count: 1 });
    db.membership.findMany.mockResolvedValue([]);
    db.membership.deleteMany.mockResolvedValue({ count: 1 });

    const module = await Test.createTestingModule({
      providers: [
        PortalStaffService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();
    service = module.get(PortalStaffService);
  });

  const refusesToAdd = async (error: Error) => {
    await expect(service.add(owner, person)).rejects.toEqual(error);
    expect(prisma.membership.create).not.toHaveBeenCalled();
  };

  describe('list', () => {
    it('lists the staff through the owner’s tenant client', async () => {
      const branch = { id: 'branch-1', name: 'Hamra' };
      db.membership.findMany.mockResolvedValue([
        {
          id: 'membership-1',
          role: 'OWNER',
          user: {
            firstName: 'Karim',
            lastName: 'Aoun',
            email: 'karim@example.com',
          },
          branch: null,
        },
        {
          id: 'membership-2',
          role: 'MANAGER',
          user: {
            firstName: 'Lina',
            lastName: 'Fares',
            email: 'lina@example.com',
          },
          branch,
        },
      ]);
      expect(await service.list(owner)).toEqual({
        items: [
          {
            id: 'membership-1',
            role: 'OWNER',
            name: 'Karim Aoun',
            email: 'karim@example.com',
            branch: null,
          },
          {
            id: 'membership-2',
            role: 'MANAGER',
            name: 'Lina Fares',
            email: 'lina@example.com',
            branch,
          },
        ],
      });
      expect(prisma.forTenant).toHaveBeenCalledWith(owner);
    });
  });

  describe('add', () => {
    it('makes the account a manager of one branch', async () => {
      await service.add(owner, person);
      expect(prisma.membership.create).toHaveBeenCalledWith({
        data: {
          userId: 'user-1',
          restaurantId: 'restaurant-1',
          role: 'MANAGER',
          branchId: 'branch-1',
        },
      });
    });

    it('locks the restaurant, then the person, before checking what can change', async () => {
      await service.add(owner, person);
      expect(steps).toEqual([
        'lock restaurant',
        'check branch',
        'lock user',
        'check membership',
        'check other restaurants',
        'check claim',
      ]);
    });

    it('refuses an email without an account', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      await refusesToAdd(new NotFoundException(NO_ACCOUNT));
    });

    it('refuses an account deleted before it was locked', async () => {
      account = undefined;
      await refusesToAdd(new NotFoundException(NO_ACCOUNT));
    });

    it('refuses an admin', async () => {
      account = { role: 'SUPER_ADMIN', suspendedAt: null };
      await refusesToAdd(new ConflictException(ACCOUNT_IS_ADMIN));
    });

    it('refuses a suspended account', async () => {
      account = { role: 'MEMBER', suspendedAt: new Date() };
      await refusesToAdd(new ConflictException(ACCOUNT_SUSPENDED));
    });

    it('refuses someone already on the staff', async () => {
      prisma.membership.findFirst.mockResolvedValue({ id: 'membership-2' });
      worksSomewhere = true;
      await refusesToAdd(new ConflictException(ALREADY_ON_STAFF));
    });

    it('refuses someone who works for another restaurant', async () => {
      worksSomewhere = true;
      await refusesToAdd(new ConflictException(WORKS_ELSEWHERE));
      expect(prisma.actingAs).toHaveBeenCalledWith({
        restaurantId: 'restaurant-1',
      });
    });

    it('refuses someone with an open claim', async () => {
      prisma.claim.findFirst.mockResolvedValue({ id: 'claim-1' });
      await refusesToAdd(new ConflictException(HAS_OPEN_CLAIM));
      expect(prisma.claim.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            claimantId: 'user-1',
            status: { in: ['PENDING', 'NEEDS_INFO'] },
          },
        }),
      );
    });

    it('refuses a branch of another restaurant', async () => {
      prisma.branch.findFirst.mockResolvedValue(null);
      await refusesToAdd(new NotFoundException(BRANCH_NOT_FOUND));
      expect(prisma.branch.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'branch-1', restaurantId: 'restaurant-1' },
        }),
      );
    });

    it('refuses an archived branch', async () => {
      prisma.branch.findFirst.mockResolvedValue({ archivedAt: new Date() });
      await refusesToAdd(new ConflictException(STAFF_BRANCH_ARCHIVED));
    });
  });

  describe('move', () => {
    beforeEach(() => {
      prisma.membership.findFirst.mockImplementation(() => {
        steps.push('read staff');
        return Promise.resolve({ role: 'MANAGER', userId: 'user-1' });
      });
    });

    const refusesToMove = async (error: Error) => {
      await expect(
        service.move(owner, 'membership-2', 'branch-2'),
      ).rejects.toEqual(error);
      expect(prisma.membership.updateMany).not.toHaveBeenCalled();
    };

    it('changes the manager’s branch, under both locks', async () => {
      await service.move(owner, 'membership-2', 'branch-2');
      expect(prisma.membership.updateMany).toHaveBeenCalledWith({
        where: {
          id: 'membership-2',
          restaurantId: 'restaurant-1',
          role: 'MANAGER',
        },
        data: { branchId: 'branch-2' },
      });
      expect(steps).toEqual([
        'lock restaurant',
        'read staff',
        'check branch',
        'lock user',
      ]);
    });

    it('answers 404 for another restaurant’s staff', async () => {
      prisma.membership.findFirst.mockResolvedValue(null);
      await refusesToMove(new NotFoundException(STAFF_NOT_FOUND));
      expect(prisma.membership.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'membership-2', restaurantId: 'restaurant-1' },
        }),
      );
    });

    it('refuses to give the owner a branch', async () => {
      prisma.membership.findFirst.mockResolvedValue({
        role: 'OWNER',
        userId: 'user-9',
      });
      await refusesToMove(new ForbiddenException(OWNER_FIXED));
    });

    it('refuses a branch of another restaurant', async () => {
      prisma.branch.findFirst.mockResolvedValue(null);
      await refusesToMove(new NotFoundException(BRANCH_NOT_FOUND));
    });

    it('refuses an archived branch', async () => {
      prisma.branch.findFirst.mockResolvedValue({ archivedAt: new Date() });
      await refusesToMove(new ConflictException(STAFF_BRANCH_ARCHIVED));
    });

    it('answers 404 when the manager was removed meanwhile', async () => {
      prisma.membership.updateMany.mockResolvedValue({ count: 0 });
      await expect(
        service.move(owner, 'membership-2', 'branch-2'),
      ).rejects.toEqual(new NotFoundException(STAFF_NOT_FOUND));
    });
  });

  describe('remove', () => {
    it('deletes a manager’s membership through the tenant client', async () => {
      await service.remove(owner, 'membership-2');
      expect(prisma.forTenant).toHaveBeenCalledWith(owner);
      expect(db.membership.deleteMany).toHaveBeenCalledWith({
        where: { id: 'membership-2', role: 'MANAGER' },
      });
    });

    it('refuses to remove the owner', async () => {
      db.membership.deleteMany.mockResolvedValue({ count: 0 });
      db.membership.findUnique.mockResolvedValue({ id: 'membership-1' });
      await expect(service.remove(owner, 'membership-1')).rejects.toEqual(
        new ForbiddenException(OWNER_FIXED),
      );
    });

    it('answers 404 for another restaurant’s staff', async () => {
      db.membership.deleteMany.mockResolvedValue({ count: 0 });
      db.membership.findUnique.mockResolvedValue(null);
      await expect(service.remove(owner, 'membership-9')).rejects.toEqual(
        new NotFoundException(STAFF_NOT_FOUND),
      );
    });
  });
});
