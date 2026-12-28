import { Prisma } from '@repo/db';
import { callerSql, type Caller } from './caller';
import {
  callerOf,
  runScoped,
  scopeArgs,
  TenantScopeError,
  type QueryParams,
  type TenantScope,
} from './tenant-scope';

const owner: TenantScope = { restaurantId: 'r1' };
const manager: TenantScope = { restaurantId: 'r1', branchId: 'b1' };

describe('scopeArgs', () => {
  describe("an owner's or a tenant job's client", () => {
    it('adds restaurantId to a query without a where', () => {
      expect(scopeArgs('Review', 'findMany', undefined, owner)).toEqual({
        where: { AND: [{ restaurantId: 'r1' }] },
      });
    });

    it("keeps the caller's conditions, unique key and own AND", () => {
      expect(
        scopeArgs(
          'Branch',
          'findUnique',
          { where: { id: 'x', AND: { name: 'A' } }, select: { id: true } },
          owner,
        ),
      ).toEqual({
        where: { id: 'x', AND: [{ name: 'A' }, { restaurantId: 'r1' }] },
        select: { id: true },
      });
    });

    it("can't be widened by the caller's own restaurantId", () => {
      expect(
        scopeArgs(
          'Review',
          'findMany',
          { where: { restaurantId: 'r2' } },
          owner,
        ),
      ).toEqual({
        where: { restaurantId: 'r2', AND: [{ restaurantId: 'r1' }] },
      });
    });

    it.each([
      'findUniqueOrThrow',
      'findFirst',
      'findFirstOrThrow',
      'count',
      'aggregate',
      'groupBy',
      'delete',
      'deleteMany',
    ])('scopes %s', (operation) => {
      expect(
        scopeArgs('OpeningHours', operation, { where: { id: 'x' } }, owner)
          .where,
      ).toEqual({ id: 'x', AND: [{ restaurantId: 'r1' }] });
    });

    it.each(['update', 'updateMany', 'updateManyAndReturn'])(
      'scopes %s',
      (operation) => {
        expect(
          scopeArgs(
            'OpeningHours',
            operation,
            { where: { id: 'x' }, data: { opensAt: 600 } },
            owner,
          ),
        ).toEqual({
          where: { id: 'x', AND: [{ restaurantId: 'r1' }] },
          data: { opensAt: 600 },
        });
      },
    );

    it('sets restaurantId on new rows', () => {
      expect(
        scopeArgs(
          'OpeningHours',
          'create',
          { data: { branchId: 'b1', dayOfWeek: 1 } },
          owner,
        ),
      ).toEqual({ data: { branchId: 'b1', dayOfWeek: 1, restaurantId: 'r1' } });
      expect(
        scopeArgs(
          'OpeningHours',
          'createManyAndReturn',
          { data: [{ dayOfWeek: 1 }, { dayOfWeek: 2, restaurantId: 'r1' }] },
          owner,
        ),
      ).toEqual({
        data: [
          { dayOfWeek: 1, restaurantId: 'r1' },
          { dayOfWeek: 2, restaurantId: 'r1' },
        ],
      });
    });

    it('refuses a new row in another restaurant', () => {
      expect(() =>
        scopeArgs(
          'OpeningHours',
          'create',
          { data: { restaurantId: 'r2' } },
          owner,
        ),
      ).toThrow(TenantScopeError);
    });

    it.each([{ restaurantId: 'r2' }, { restaurantId: { set: 'r2' } }])(
      'refuses moving a row to another restaurant: %o',
      (data) => {
        expect(() =>
          scopeArgs('Branch', 'updateMany', { data }, owner),
        ).toThrow(TenantScopeError);
      },
    );

    it('allows an update that leaves restaurantId as it is', () => {
      expect(() =>
        scopeArgs(
          'Branch',
          'update',
          { where: { id: 'x' }, data: { restaurantId: 'r1', name: 'New' } },
          owner,
        ),
      ).not.toThrow();
    });

    // A relation write can attach, or move a row into, another restaurant
    it.each([
      [
        'create',
        { data: { body: 'Hi', review: { connect: { id: 'other' } } } },
      ],
      [
        'update',
        { where: { id: 'x' }, data: { review: { connect: { id: 'other' } } } },
      ],
      [
        'upsert',
        {
          where: { id: 'x' },
          create: { reviewId: 'rev1', body: 'Hi' },
          update: { restaurant: { connect: { id: 'r2' } } },
        },
      ],
    ])('refuses a nested write in %s', (operation, args) => {
      expect(() => scopeArgs('ReviewReply', operation, args, owner)).toThrow(
        /nested write/,
      );
    });

    it('scopes the where, create and update of an upsert', () => {
      expect(
        scopeArgs(
          'BranchTag',
          'upsert',
          {
            where: { id: 'x' },
            create: { branchId: 'b1', tagId: 't1' },
            update: { active: true },
          },
          owner,
        ),
      ).toEqual({
        where: { id: 'x', AND: [{ restaurantId: 'r1' }] },
        create: { branchId: 'b1', tagId: 't1', restaurantId: 'r1' },
        update: { active: true },
      });
    });

    it('matches the restaurant itself by id', () => {
      expect(
        scopeArgs(
          'Restaurant',
          'update',
          { where: { id: 'x' }, data: { description: 'New' } },
          owner,
        ),
      ).toEqual({
        where: { id: 'x', AND: [{ id: 'r1' }] },
        data: { description: 'New' },
      });
    });

    // A new id would cascade into every restaurantId
    it.each([{ id: 'r2' }, { id: { set: 'r2' } }])(
      "refuses changing the restaurant's id: %o",
      (data) => {
        expect(() =>
          scopeArgs(
            'Restaurant',
            'update',
            { where: { id: 'r1' }, data },
            owner,
          ),
        ).toThrow(TenantScopeError);
      },
    );

    it.each(['User', 'Area', 'Favourite', 'ReviewReport', 'ClaimDocument'])(
      'refuses %s, which has no restaurantId',
      (model) => {
        expect(() => scopeArgs(model, 'findMany', {}, owner)).toThrow(
          /has no restaurantId/,
        );
      },
    );

    it('refuses an operation it does not know', () => {
      expect(() => scopeArgs('Review', 'findRaw', {}, owner)).toThrow(
        TenantScopeError,
      );
    });

    // New tables are classified by their columns, with no change to the extension
    it('scopes every table that has a restaurantId column, except Claim and ImportItem', () => {
      const enums = Prisma as unknown as Record<string, Record<string, string>>;
      for (const model of Object.values(Prisma.ModelName)) {
        const columns = Object.values(enums[`${model}ScalarFieldEnum`] ?? {});
        if (model === 'Restaurant') {
          expect(scopeArgs(model, 'findMany', {}, owner).where).toEqual({
            AND: [{ id: 'r1' }],
          });
        } else if (
          columns.includes('restaurantId') &&
          !['Claim', 'ImportItem'].includes(model)
        ) {
          expect(scopeArgs(model, 'findMany', {}, owner).where).toEqual({
            AND: [{ restaurantId: 'r1' }],
          });
        } else {
          expect(() => scopeArgs(model, 'findMany', {}, owner)).toThrow(
            TenantScopeError,
          );
        }
      }
    });
  });

  describe("a manager's client", () => {
    it('narrows tables with a branchId column to the branch', () => {
      expect(scopeArgs('Review', 'findMany', {}, manager).where).toEqual({
        AND: [{ restaurantId: 'r1', branchId: 'b1' }],
      });
    });

    it('narrows Branch to their own', () => {
      expect(scopeArgs('Branch', 'findMany', {}, manager).where).toEqual({
        AND: [{ restaurantId: 'r1', id: 'b1' }],
      });
    });

    it('narrows replies through their review', () => {
      expect(scopeArgs('ReviewReply', 'findMany', {}, manager).where).toEqual({
        AND: [{ restaurantId: 'r1', review: { branchId: 'b1' } }],
      });
    });

    it("refuses changing their branch's id", () => {
      expect(() =>
        scopeArgs(
          'Branch',
          'update',
          { where: { id: 'b1' }, data: { id: 'b2' } },
          manager,
        ),
      ).toThrow(TenantScopeError);
    });

    it('sets the branch on new rows and refuses another branch', () => {
      expect(
        scopeArgs('BranchPhoto', 'create', { data: { path: 'p' } }, manager)
          .data,
      ).toEqual({ path: 'p', restaurantId: 'r1', branchId: 'b1' });
      expect(() =>
        scopeArgs(
          'BranchPhoto',
          'create',
          { data: { branchId: 'b2' } },
          manager,
        ),
      ).toThrow(TenantScopeError);
      expect(() =>
        scopeArgs(
          'BranchPhoto',
          'updateMany',
          { data: { branchId: 'b2' } },
          manager,
        ),
      ).toThrow(TenantScopeError);
    });

    it('reads the restaurant itself', () => {
      expect(scopeArgs('Restaurant', 'findFirst', {}, manager).where).toEqual({
        AND: [{ id: 'r1' }],
      });
    });

    it("reads their branch's memberships", () => {
      expect(scopeArgs('Membership', 'findMany', {}, manager).where).toEqual({
        AND: [{ restaurantId: 'r1', branchId: 'b1' }],
      });
    });

    // Covers new tables too: one without a branchId column is refused until
    // someone decides how to narrow it
    it('reaches nothing but the restaurant without narrowing to the branch', () => {
      const whereFor = (model: string) => {
        try {
          return JSON.stringify(scopeArgs(model, 'findMany', {}, manager));
        } catch {
          return 'refused';
        }
      };
      expect(
        Object.values(Prisma.ModelName).filter((model) => {
          const where = whereFor(model);
          return where !== 'refused' && !where.includes('"b1"');
        }),
      ).toEqual(['Restaurant']);
    });
  });

  // A claim names a restaurant, but claimants send it and admins decide it
  it.each([
    ['findMany', {}],
    ['updateMany', { data: { status: 'APPROVED' } }],
    ['deleteMany', {}],
  ])('refuses Claim.%s to owners and managers', (operation, args) => {
    for (const scope of [owner, manager]) {
      expect(() => scopeArgs('Claim', operation, args, scope)).toThrow(
        /isn't the restaurant's own data/,
      );
    }
  });

  // An import log names a restaurant, but admins run imports and read their logs
  it.each([
    ['findMany', {}],
    ['deleteMany', {}],
  ])('refuses ImportItem.%s to owners and managers', (operation, args) => {
    for (const scope of [owner, manager]) {
      expect(() => scopeArgs('ImportItem', operation, args, scope)).toThrow(
        /isn't the restaurant's own data/,
      );
    }
  });

  describe('what each role may write', () => {
    const writes = {
      create: ['create', 'createMany', 'createManyAndReturn'],
      update: ['update', 'updateMany', 'updateManyAndReturn'],
      delete: ['delete', 'deleteMany'],
    };
    const attempt = (model: string, operation: string, scope: TenantScope) => {
      const args = operation.startsWith('delete')
        ? { where: { id: 'x' } }
        : { data: {} };
      return () => scopeArgs(model, operation, args, scope);
    };

    it.each([
      // table, write, owner, manager
      ['Restaurant', 'create', false, false],
      ['Restaurant', 'update', true, false],
      ['Restaurant', 'delete', false, false],
      ['Branch', 'create', true, false],
      ['Branch', 'update', true, true],
      ['Branch', 'delete', false, false], // archived instead
      ['Membership', 'create', true, false],
      ['Membership', 'update', true, false],
      ['Membership', 'delete', true, false],
      ['Review', 'create', false, false],
      ['Review', 'update', false, false],
      ['Review', 'delete', false, false],
      ['ReviewReply', 'create', true, true],
      ['ReviewReply', 'update', true, true],
      ['ReviewReply', 'delete', true, true],
      ['OpeningHours', 'create', true, true],
      ['OpeningHours', 'update', true, true],
      ['OpeningHours', 'delete', true, true],
    ] as const)(
      '%s %s: owner %s, manager %s',
      (model, write, ownerMay, managerMay) => {
        for (const operation of writes[write]) {
          for (const [scope, allowed] of [
            [owner, ownerMay],
            [manager, managerMay],
          ] as const) {
            const run = attempt(model, operation, scope);
            if (allowed) expect(run).not.toThrow();
            else expect(run).toThrow(/isn't allowed on/);
          }
        }
      },
    );

    it.each([
      ['Restaurant', owner],
      ['Review', owner],
      ['Membership', manager],
      ['Branch', manager],
    ])('refuses an upsert on %s without both rights', (model, scope) => {
      expect(() =>
        scopeArgs(
          model,
          'upsert',
          { where: { id: 'x' }, create: {}, update: {} },
          scope,
        ),
      ).toThrow(/isn't allowed on/);
    });
  });

  // It would leave its review unanswered, and could end up in another branch
  describe.each([
    ["an owner's client", owner],
    ["a manager's client", manager],
  ])('a reply on %s', (_label, scope) => {
    it.each([
      ['update', { where: { id: 'x' }, data: { reviewId: 'rev2' } }],
      ['updateMany', { data: { reviewId: { set: 'rev2' } } }],
      ['updateManyAndReturn', { data: { reviewId: 'rev2' } }],
      [
        'upsert',
        {
          where: { id: 'x' },
          create: { reviewId: 'rev1', body: 'Thanks' },
          update: { reviewId: 'rev2' },
        },
      ],
    ])("can't move to another review in %s", (operation, args) => {
      expect(() => scopeArgs('ReviewReply', operation, args, scope)).toThrow(
        /reviewId can't be changed/,
      );
    });

    it('can still be edited', () => {
      expect(
        scopeArgs(
          'ReviewReply',
          'update',
          { where: { id: 'x' }, data: { body: 'Thanks again' } },
          scope,
        ).data,
      ).toEqual({ body: 'Thanks again' });
    });
  });

  // `where: { restaurantId: undefined }` would match every restaurant
  it.each([
    ['no scope', undefined],
    ['no restaurantId', {}],
    ['an undefined restaurantId', { restaurantId: undefined }],
    ['an empty restaurantId', { restaurantId: '' }],
    ['an empty branchId', { restaurantId: 'r1', branchId: '' }],
  ])('refuses %s', (_label, scope) => {
    expect(() =>
      scopeArgs('Review', 'findMany', {}, scope as unknown as TenantScope),
    ).toThrow(TenantScopeError);
  });
});

describe('runScoped', () => {
  const query = jest.fn();
  const countReviews = jest.fn();
  const run = (params: Omit<QueryParams, 'query'>, scope: TenantScope) =>
    runScoped({ ...params, query }, scope, countReviews);

  beforeEach(() => {
    jest.resetAllMocks();
    query.mockResolvedValue('rows');
  });

  it('runs the query with its scope', async () => {
    await expect(
      run({ model: 'Review', operation: 'findMany', args: {} }, owner),
    ).resolves.toBe('rows');
    expect(query).toHaveBeenCalledWith({
      where: { AND: [{ restaurantId: 'r1' }] },
    });
  });

  it('refuses raw SQL', async () => {
    await expect(
      run({ operation: '$queryRaw', args: [] }, owner),
    ).rejects.toThrow(/raw SQL/);
    expect(query).not.toHaveBeenCalled();
  });

  it("checks a manager's new reply against their branch", async () => {
    countReviews.mockResolvedValue(1);

    await run(
      {
        model: 'ReviewReply',
        operation: 'create',
        args: { data: { reviewId: 'rev1', body: 'Thanks' } },
      },
      manager,
    );

    expect(countReviews).toHaveBeenCalledWith({
      id: { in: ['rev1'] },
      restaurantId: 'r1',
      branchId: 'b1',
    });
    expect(query).toHaveBeenCalledWith({
      data: { reviewId: 'rev1', body: 'Thanks', restaurantId: 'r1' },
    });
  });

  it("refuses a manager's reply to another branch's review", async () => {
    countReviews.mockResolvedValue(1);

    await expect(
      run(
        {
          model: 'ReviewReply',
          operation: 'createMany',
          args: {
            data: [
              { reviewId: 'rev1', body: 'Thanks' },
              { reviewId: 'rev2', body: 'Thanks' },
            ],
          },
        },
        manager,
      ),
    ).rejects.toThrow(TenantScopeError);
    expect(query).not.toHaveBeenCalled();
  });

  it("doesn't look up an owner's reply", async () => {
    await run(
      {
        model: 'ReviewReply',
        operation: 'create',
        args: { data: { reviewId: 'rev1', body: 'Thanks' } },
      },
      owner,
    );

    expect(countReviews).not.toHaveBeenCalled();
    expect(query).toHaveBeenCalled();
  });
});

describe('callerOf', () => {
  it("is the restaurant for its staff and jobs, even a manager's", () => {
    expect(callerOf(owner)).toEqual({ restaurantId: 'r1' });
    expect(callerOf(manager)).toEqual({ restaurantId: 'r1' });
  });

  it('is the admin, never the restaurant, for an admin editing it', () => {
    expect(callerOf({ restaurantId: 'r1', adminId: 'a1' })).toEqual({
      userId: 'a1',
    });
  });

  it.each([[{ restaurantId: 'r1', adminId: '' }], [{ restaurantId: '' }]])(
    'refuses %j',
    (scope) => {
      expect(() => callerOf(scope)).toThrow(TenantScopeError);
    },
  );
});

describe('callerSql', () => {
  it('sets one and clears the other, for this transaction only', () => {
    expect(callerSql({ userId: 'u1' }).values).toEqual(['u1', '']);
    const restaurant = callerSql({ restaurantId: 'r1' });
    expect(restaurant.values).toEqual(['', 'r1']);
    expect(restaurant.sql.match(/, true\)/g)).toHaveLength(2);
  });

  it.each([
    [{}],
    [{ userId: '' }],
    [{ userId: null }],
    [{ userId: 'u1', restaurantId: 'r1' }],
  ])('refuses %j', (caller) => {
    expect(() => callerSql(caller as unknown as Caller)).toThrow(
      'A caller needs',
    );
  });
});
