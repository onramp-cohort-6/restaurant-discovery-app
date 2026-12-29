import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { getQueueToken } from '@nestjs/bullmq';
import { Test, TestingModule } from '@nestjs/testing';
import { AuthService } from './auth.service';
import { SessionService } from './session.service';
import { PrismaService } from '../database/prisma.service';
import { MAIL_JOBS, MAIL_QUEUE } from '../mail/mail.constants';
import type { User } from '@repo/db';

describe('AuthService', () => {
  let service: AuthService;
  const prisma = {
    user: {
      findUnique: jest.fn(),
      update: jest.fn(),
      createMany: jest.fn(),
      updateMany: jest.fn(),
    },
    userCuisine: { count: jest.fn() },
    restaurant: { findUniqueOrThrow: jest.fn() },
    magicLink: {
      findUnique: jest.fn(),
      updateMany: jest.fn(),
      create: jest.fn(),
    },
  };
  const sessionService = { createSession: jest.fn() };
  const mailQueue = { add: jest.fn() };

  const user = {
    id: 'user-1',
    email: 'user@example.com',
    firstName: 'Maya',
    lastName: 'Haddad',
    role: 'MEMBER',
    isConfirmed: true,
  };
  const magicLink = {
    id: 'link-1',
    userId: user.id,
    usedAt: null,
    expiresAt: new Date(Date.now() + 60_000),
    user,
  };

  beforeEach(async () => {
    jest.resetAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: PrismaService, useValue: prisma },
        { provide: SessionService, useValue: sessionService },
        { provide: getQueueToken(MAIL_QUEUE), useValue: mailQueue },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  describe('requestMagicLink', () => {
    it('does not reveal that an email is unknown', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(
        service.requestMagicLink('nobody@example.com'),
      ).resolves.toEqual({ success: true });
      expect(mailQueue.add).not.toHaveBeenCalled();
    });

    it('queues an email for a known user', async () => {
      prisma.user.findUnique.mockResolvedValue(user);

      await service.requestMagicLink(user.email);

      expect(prisma.magicLink.create).toHaveBeenCalledTimes(1);
      expect(mailQueue.add).toHaveBeenCalledTimes(1);
    });

    it('sends no link to a suspended user, and does not say so', async () => {
      prisma.user.findUnique.mockResolvedValue({
        ...user,
        suspendedAt: new Date(),
      });

      await expect(service.requestMagicLink(user.email)).resolves.toEqual({
        success: true,
      });
      expect(prisma.magicLink.create).not.toHaveBeenCalled();
      expect(mailQueue.add).not.toHaveBeenCalled();
    });
  });

  describe('signUp', () => {
    const request = {
      firstName: 'Maya',
      lastName: 'Haddad',
      email: user.email,
    };

    it('creates an account and emails a link without the typed name', async () => {
      prisma.user.createMany.mockResolvedValue({ count: 1 });
      prisma.user.findUnique.mockResolvedValue({ ...user, isConfirmed: false });

      await expect(service.signUp(request)).resolves.toEqual({ success: true });
      expect(prisma.user.createMany).toHaveBeenCalledWith({
        data: [{ email: user.email, firstName: 'Maya', lastName: 'Haddad' }],
        skipDuplicates: true,
      });
      expect(prisma.user.updateMany).not.toHaveBeenCalled();
      expect(mailQueue.add).toHaveBeenCalledWith(MAIL_JOBS.SEND_MAGIC_LINK, {
        email: user.email,
        magicLink: expect.any(String) as string,
      });
    });

    it('renames an existing account only while it is unconfirmed', async () => {
      prisma.user.createMany.mockResolvedValue({ count: 0 });
      prisma.user.findUnique.mockResolvedValue(user);

      await expect(service.signUp(request)).resolves.toEqual({ success: true });
      expect(prisma.user.updateMany).toHaveBeenCalledWith({
        where: { email: user.email, isConfirmed: false, suspendedAt: null },
        data: { firstName: 'Maya', lastName: 'Haddad' },
      });
      expect(mailQueue.add).toHaveBeenCalledWith(MAIL_JOBS.SEND_MAGIC_LINK, {
        email: user.email,
        magicLink: expect.any(String) as string,
      });
    });

    it('sends nothing to a suspended account, and does not say so', async () => {
      prisma.user.createMany.mockResolvedValue({ count: 0 });
      prisma.user.findUnique.mockResolvedValue({
        ...user,
        suspendedAt: new Date(),
      });

      await expect(service.signUp(request)).resolves.toEqual({ success: true });
      expect(mailQueue.add).not.toHaveBeenCalled();
    });
  });

  describe('verifyMagicLink', () => {
    it('creates a session for a valid link', async () => {
      prisma.magicLink.findUnique.mockResolvedValue(magicLink);
      prisma.magicLink.updateMany.mockResolvedValue({ count: 1 });
      sessionService.createSession.mockResolvedValue('session-1');

      await expect(service.verifyMagicLink('token')).resolves.toEqual({
        sessionId: 'session-1',
        user: { ...user, name: 'Maya Haddad' },
      });
    });

    it.each([
      ['unknown', null],
      ['used', { ...magicLink, usedAt: new Date() }],
      ['expired', { ...magicLink, expiresAt: new Date(0) }],
    ])('rejects an %s link', async (_label, link) => {
      prisma.magicLink.findUnique.mockResolvedValue(link);

      await expect(service.verifyMagicLink('token')).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(sessionService.createSession).not.toHaveBeenCalled();
    });

    it('refuses a link sent before the account was suspended', async () => {
      prisma.magicLink.findUnique.mockResolvedValue({
        ...magicLink,
        user: { ...user, suspendedAt: new Date() },
      });

      await expect(service.verifyMagicLink('token')).rejects.toBeInstanceOf(
        ForbiddenException,
      );
      expect(prisma.magicLink.updateMany).not.toHaveBeenCalled();
      expect(sessionService.createSession).not.toHaveBeenCalled();
    });

    it('rejects when a concurrent request claims the link first', async () => {
      prisma.magicLink.findUnique.mockResolvedValue(magicLink);
      prisma.magicLink.updateMany.mockResolvedValue({ count: 0 });

      await expect(service.verifyMagicLink('token')).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(sessionService.createSession).not.toHaveBeenCalled();
    });
  });

  describe('getMe', () => {
    const me = { ...user, suspendedAt: null } as unknown as User;

    it("adds the owner's or manager's restaurant", async () => {
      prisma.restaurant.findUniqueOrThrow.mockResolvedValue({
        name: 'Cedar & Thyme',
      });

      await expect(
        service.getMe(me, {
          id: 'membership-1',
          restaurantId: 'restaurant-1',
          role: 'MANAGER',
          branchId: 'branch-1',
        }),
      ).resolves.toEqual({
        id: user.id,
        email: user.email,
        name: 'Maya Haddad',
        firstName: 'Maya',
        lastName: 'Haddad',
        role: user.role,
        isConfirmed: user.isConfirmed,
        membership: {
          restaurantId: 'restaurant-1',
          restaurantName: 'Cedar & Thyme',
          role: 'MANAGER',
        },
        needsCuisines: false,
      });
      expect(prisma.restaurant.findUniqueOrThrow).toHaveBeenCalledWith({
        where: { id: 'restaurant-1' },
        select: { name: true },
      });
    });

    it('answers a null membership for a diner or an admin', async () => {
      await expect(service.getMe(me, null)).resolves.toMatchObject({
        id: user.id,
        membership: null,
      });
      expect(prisma.restaurant.findUniqueOrThrow).not.toHaveBeenCalled();
    });

    it.each([
      ['a diner without picks', 'MEMBER', 0, true],
      ['a diner with picks', 'MEMBER', 3, false],
      ['an admin', 'SUPER_ADMIN', 0, false],
    ] as const)(
      'offers cuisines to %s: %s, %i picks',
      async (_label, role, picks, needsCuisines) => {
        prisma.userCuisine.count.mockResolvedValue(picks);

        await expect(
          service.getMe({ ...me, role }, null),
        ).resolves.toMatchObject({ needsCuisines });
      },
    );
  });
});
