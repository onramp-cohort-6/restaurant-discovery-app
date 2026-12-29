import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { nameContains } from '../common/person-name';
import { NO_LONGER_ADMIN } from '../claims/lock-claimant';
import { SessionService } from '../auth/session.service';
import { PrismaService } from '../database/prisma.service';
import {
  AdminUsersService,
  HAS_OPEN_CLAIM,
  OWN_ACCOUNT,
  SUSPENDED_ACCOUNT,
  USER_NOT_FOUND,
  WORKS_FOR_RESTAURANT,
} from './admin-users.service';

interface Account {
  role: string;
  suspendedAt: Date | null;
}

describe('AdminUsersService', () => {
  let service: AdminUsersService;
  const prisma = {
    actingAs: jest.fn(),
    $transaction: jest.fn(),
    $queryRaw: jest.fn(),
    user: {
      findMany: jest.fn(),
      count: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    membership: { findFirst: jest.fn() },
    claim: { findFirst: jest.fn() },
  };
  const sessions = { deleteAllUserSessions: jest.fn() };

  // The accounts as the locks read them
  let accounts: Record<string, Account>;
  // What happened, in order
  let steps: string[];

  const ADMIN = 'b-admin';
  const USER = 'a-user';
  const row = {
    id: USER,
    firstName: 'Maya',
    lastName: 'Haddad',
    email: 'maya@example.com',
    role: 'MEMBER',
    suspendedAt: null,
    memberships: [],
    claims: [],
  };

  beforeEach(async () => {
    jest.resetAllMocks();
    steps = [];
    accounts = {
      [ADMIN]: { role: 'SUPER_ADMIN', suspendedAt: null },
      [USER]: { role: 'MEMBER', suspendedAt: null },
    };
    prisma.actingAs.mockReturnValue(prisma);
    prisma.$transaction.mockImplementation(
      async (run: (tx: typeof prisma) => Promise<unknown>) => {
        const result = await run(prisma);
        steps.push('commit');
        return result;
      },
    );
    prisma.$queryRaw.mockImplementation(
      (sql: TemplateStringsArray, id: string) => {
        expect(sql.join('?')).toMatch(/ FOR NO KEY UPDATE$/);
        steps.push(`lock ${id}`);
        return Promise.resolve(accounts[id] ? [accounts[id]] : []);
      },
    );
    prisma.user.update.mockImplementation(() => {
      steps.push('update');
      return Promise.resolve({});
    });
    sessions.deleteAllUserSessions.mockImplementation(() => {
      steps.push('end sessions');
      return Promise.resolve();
    });
    prisma.user.findUnique.mockResolvedValue(row);
    prisma.user.findMany.mockResolvedValue([row]);
    prisma.user.count.mockResolvedValue(1);
    prisma.membership.findFirst.mockResolvedValue(null);
    prisma.claim.findFirst.mockResolvedValue(null);

    const module = await Test.createTestingModule({
      providers: [
        AdminUsersService,
        { provide: PrismaService, useValue: prisma },
        { provide: SessionService, useValue: sessions },
      ],
    }).compile();
    service = module.get(AdminUsersService);
  });

  describe('findAll', () => {
    it('reads as the admin, or every membership would be hidden', async () => {
      await service.findAll(ADMIN, { page: 1 });
      expect(prisma.actingAs).toHaveBeenCalledWith({ userId: ADMIN });
    });

    it('matches the name or email literally, one page at a time', async () => {
      await service.findAll(ADMIN, { q: '50%_a', page: 3 });
      const text = { contains: '50\\%\\_a', mode: 'insensitive' };
      expect(prisma.user.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { OR: [nameContains('50%_a'), { email: text }] },
          skip: 40,
          take: 20,
        }),
      );
    });

    it('counts a member without a membership as a diner', async () => {
      await service.findAll(ADMIN, { type: 'DINER', page: 1 });
      expect(prisma.user.count).toHaveBeenCalledWith({
        where: { role: 'MEMBER', memberships: { none: {} } },
      });
    });

    it('returns where the user works and their open claim', async () => {
      prisma.user.findMany.mockResolvedValue([
        {
          ...row,
          memberships: [
            {
              role: 'MANAGER',
              restaurant: { name: 'Cedar' },
              branch: { name: 'Hamra' },
            },
          ],
          claims: [{ restaurant: { name: 'Kumo' } }],
        },
      ]);
      const { items } = await service.findAll(ADMIN, { page: 1 });
      expect(items).toEqual([
        {
          id: USER,
          name: 'Maya Haddad',
          email: 'maya@example.com',
          role: 'MEMBER',
          suspendedAt: null,
          membership: {
            role: 'MANAGER',
            restaurantName: 'Cedar',
            branchName: 'Hamra',
          },
          openClaim: { restaurantName: 'Kumo' },
        },
      ]);
    });
  });

  // Every change goes through the same checks
  describe.each([
    ['suspend', () => service.suspend(ADMIN, USER)],
    ['reinstate', () => service.reinstate(ADMIN, USER)],
    ['setRole', () => service.setRole(ADMIN, USER, 'SUPER_ADMIN')],
  ])('%s', (_name, change) => {
    it('locks both accounts in a fixed order', async () => {
      await change();
      expect(steps.slice(0, 2)).toEqual([`lock ${USER}`, `lock ${ADMIN}`]);
    });

    it('refuses an admin who was suspended meanwhile', async () => {
      accounts[ADMIN]!.suspendedAt = new Date();
      await expect(change()).rejects.toEqual(
        new ForbiddenException(NO_LONGER_ADMIN),
      );
      expect(prisma.user.update).not.toHaveBeenCalled();
      expect(sessions.deleteAllUserSessions).not.toHaveBeenCalled();
    });

    it('refuses an admin who lost admin access meanwhile', async () => {
      accounts[ADMIN]!.role = 'MEMBER';
      await expect(change()).rejects.toEqual(
        new ForbiddenException(NO_LONGER_ADMIN),
      );
    });

    it('answers 404 for an unknown user', async () => {
      delete accounts[USER];
      await expect(change()).rejects.toEqual(
        new NotFoundException(USER_NOT_FOUND),
      );
    });
  });

  it.each([
    ['suspend', () => service.suspend(ADMIN, ADMIN)],
    ['reinstate', () => service.reinstate(ADMIN, ADMIN)],
    ['change the role of', () => service.setRole(ADMIN, ADMIN, 'MEMBER')],
  ])('refuses to %s your own account', async (_name, change) => {
    await expect(change()).rejects.toEqual(new ForbiddenException(OWN_ACCOUNT));
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  describe('suspend', () => {
    it('sets suspendedAt, then ends every session after the commit', async () => {
      await service.suspend(ADMIN, USER);
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: USER },
        data: { suspendedAt: expect.any(Date) as Date },
      });
      expect(steps.slice(2)).toEqual(['update', 'commit', 'end sessions']);
      expect(sessions.deleteAllUserSessions).toHaveBeenCalledWith(USER);
    });

    it('suspends another admin', async () => {
      accounts[USER]!.role = 'SUPER_ADMIN';
      await service.suspend(ADMIN, USER);
      expect(steps).toContain('update');
    });

    it('keeps the first date but ends the sessions again when repeated', async () => {
      accounts[USER]!.suspendedAt = new Date();
      await service.suspend(ADMIN, USER);
      expect(prisma.user.update).not.toHaveBeenCalled();
      expect(steps).toContain('end sessions');
    });
  });

  describe('reinstate', () => {
    it('ends leftover sessions before the account opens again', async () => {
      accounts[USER]!.suspendedAt = new Date();
      await service.reinstate(ADMIN, USER);
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: USER },
        data: { suspendedAt: null },
      });
      expect(steps.slice(2)).toEqual(['end sessions', 'update', 'commit']);
    });

    it('leaves an active user signed in', async () => {
      await service.reinstate(ADMIN, USER);
      expect(sessions.deleteAllUserSessions).not.toHaveBeenCalled();
      expect(prisma.user.update).not.toHaveBeenCalled();
    });
  });

  describe('setRole', () => {
    const refusesToPromote = async (message: string) => {
      await expect(service.setRole(ADMIN, USER, 'SUPER_ADMIN')).rejects.toEqual(
        new ConflictException(message),
      );
      expect(prisma.user.update).not.toHaveBeenCalled();
    };

    it('gives a diner admin access', async () => {
      await service.setRole(ADMIN, USER, 'SUPER_ADMIN');
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: USER },
        data: { role: 'SUPER_ADMIN' },
      });
    });

    it('refuses an owner or a manager', async () => {
      prisma.membership.findFirst.mockResolvedValue({ id: 'membership-1' });
      await refusesToPromote(WORKS_FOR_RESTAURANT);
    });

    it('refuses someone with an open claim', async () => {
      prisma.claim.findFirst.mockResolvedValue({ id: 'claim-1' });
      await refusesToPromote(HAS_OPEN_CLAIM);
    });

    it('refuses a suspended account', async () => {
      accounts[USER]!.suspendedAt = new Date();
      await refusesToPromote(SUSPENDED_ACCOUNT);
    });

    it('removes another admin’s access', async () => {
      accounts[USER]!.role = 'SUPER_ADMIN';
      await service.setRole(ADMIN, USER, 'MEMBER');
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: USER },
        data: { role: 'MEMBER' },
      });
    });

    it('does nothing when the role is already set', async () => {
      await service.setRole(ADMIN, USER, 'MEMBER');
      expect(prisma.user.update).not.toHaveBeenCalled();
    });
  });
});
