import { BadRequestException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../database/prisma.service';
import { AccountService } from './account.service';

describe('AccountService', () => {
  let service: AccountService;
  const tx = {
    $queryRaw: jest.fn(),
    userCuisine: { deleteMany: jest.fn(), createMany: jest.fn() },
  };
  const prisma = {
    cuisine: { findMany: jest.fn() },
    $transaction: jest.fn(),
  };
  const slugs = ['italian', 'japanese', 'lebanese'];

  beforeEach(async () => {
    jest.resetAllMocks();
    prisma.$transaction.mockImplementation(
      (run: (client: unknown) => unknown) => run(tx),
    );
    tx.$queryRaw.mockResolvedValue([]);

    const module: TestingModule = await Test.createTestingModule({
      providers: [AccountService, { provide: PrismaService, useValue: prisma }],
    }).compile();
    service = module.get(AccountService);
  });

  it('locks the account, then replaces the old picks', async () => {
    prisma.cuisine.findMany.mockResolvedValue([
      { id: 'c1' },
      { id: 'c2' },
      { id: 'c3' },
    ]);

    await expect(service.updateCuisines('user-1', slugs)).resolves.toEqual({
      cuisineSlugs: slugs,
    });
    expect(tx.userCuisine.deleteMany).toHaveBeenCalledWith({
      where: { userId: 'user-1' },
    });
    expect(tx.userCuisine.createMany).toHaveBeenCalledWith({
      data: ['c1', 'c2', 'c3'].map((cuisineId) => ({
        userId: 'user-1',
        cuisineId,
      })),
    });
    const [locked] = tx.$queryRaw.mock.invocationCallOrder;
    const [deleted] = tx.userCuisine.deleteMany.mock.invocationCallOrder;
    expect(locked).toBeLessThan(deleted!);
  });

  it('keeps the old picks when a cuisine is unknown', async () => {
    prisma.cuisine.findMany.mockResolvedValue([{ id: 'c1' }, { id: 'c2' }]);

    await expect(
      service.updateCuisines('user-1', slugs),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});
