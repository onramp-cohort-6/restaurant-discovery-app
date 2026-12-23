import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { PrismaClient } from '../../src/generated/prisma/client';
import { importRestaurants } from './import-restaurants';

describe('importRestaurants', () => {
  // The lock must let foreign-key checks through, which FOR UPDATE doesn't: a
  // new review makes one while it holds its branch, and the two would deadlock
  it('locks a restaurant it knows, and skips it if it is claimed', async () => {
    const locks: string[] = [];
    const tx = {
      restaurant: { findUnique: () => ({ id: 'restaurant-1' }) },
      $queryRaw: (sql: TemplateStringsArray) => {
        locks.push(sql.join('?'));
        return [{ claimedAt: new Date() }];
      },
      importItem: { createMany: () => null },
    };
    const empty = { findMany: async () => [] };
    const prisma = {
      cuisine: empty,
      area: empty,
      tag: empty,
      importRun: { create: () => ({ id: 'run-1' }), update: () => null },
      $transaction: (work: (client: typeof tx) => unknown) => work(tx),
    } as unknown as PrismaClient;

    const summary = await importRestaurants(prisma, {
      externalSource: 'test',
      restaurants: [
        {
          externalId: 'r1',
          name: 'Test',
          description: null,
          cuisine: 'other',
          branches: [],
        },
      ],
    });

    assert.equal(summary.counts.SKIPPED_CLAIMED.RESTAURANT, 1);
    assert.match(locks.join(), /FROM "Restaurant" .* FOR NO KEY UPDATE$/);
  });
});
