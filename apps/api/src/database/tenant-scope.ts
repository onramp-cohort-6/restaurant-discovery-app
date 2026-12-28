import { Prisma } from '@repo/db';
import type { Caller } from './caller';

/**
 * The restaurant a tenant client works in and, for a manager, their one branch.
 * Pass the caller's membership, or `{ restaurantId }` (plus `branchId`) in a tenant job.
 */
export interface TenantScope {
  restaurantId: string;
  /** A manager's branch: every query is narrowed to it. */
  branchId?: string | null;
  /** Set when an admin edits the restaurant: they act as themselves, not as its staff. */
  adminId?: string;
}

/**
 * A query a tenant client refuses to run. It means the calling code is wrong, so it is
 * not turned into an HTTP error: the request fails with a 500 and the log says why.
 */
export class TenantScopeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TenantScopeError';
  }
}

/** Counts reviews matching a filter: how a manager's new reply is checked against their branch. */
export type CountReviews = (where: Prisma.ReviewWhereInput) => Promise<number>;

type Row = Record<string, unknown>;

interface ResolvedScope {
  restaurantId: string;
  branchId: string | null;
}

/** What a client may do to a table besides reading it. */
interface Access {
  canCreate: boolean;
  canUpdate: boolean;
  canDelete: boolean;
}

interface Rule extends Access {
  columns: ReadonlySet<string>;
  /** Added to every where clause, next to the caller's own conditions. */
  where: Row;
  /** Columns a new row gets and an update may not change. */
  fixed: Record<string, string>;
  /** Columns an update may not set at all. */
  locked: readonly string[];
}

const READ_ONLY: Access = {
  canCreate: false,
  canUpdate: false,
  canDelete: false,
};
const READ_WRITE: Access = {
  canCreate: true,
  canUpdate: true,
  canDelete: true,
};

// Each model's columns, read from the generated client, so a new table with a
// restaurantId column is scoped without a change here.
const COLUMNS = new Map<string, ReadonlySet<string>>(
  Object.values(Prisma.ModelName).map((model) => {
    const fields = (Prisma as unknown as Record<string, Row | undefined>)[
      `${model}ScalarFieldEnum`
    ];
    if (!fields) {
      throw new Error(`Prisma.${model}ScalarFieldEnum is missing`);
    }
    return [model, new Set(Object.values(fields).map(String))];
  }),
);

const READS = new Set([
  'findUnique',
  'findUniqueOrThrow',
  'findFirst',
  'findFirstOrThrow',
  'findMany',
  'count',
  'aggregate',
  'groupBy',
]);
const UPDATES = new Set(['update', 'updateMany', 'updateManyAndReturn']);
const DELETES = new Set(['delete', 'deleteMany']);
const CREATES = new Set(['create', 'createMany', 'createManyAndReturn']);

/**
 * Rewrites one query's arguments so it only reaches the scope's rows:
 *
 * - Tables with a `restaurantId` column get `restaurantId` added to every where clause,
 *   set on every new row, and an update can't change it. `Restaurant` is matched by `id`,
 *   which can't change either.
 * - A manager's scope also narrows to their branch: `branchId`, or `id` on `Branch`, or the
 *   review's branch on `ReviewReply`, and an update can't change those.
 * - Refused: tables that aren't the restaurant's data (those without `restaurantId`, such as
 *   users, areas and favourites, and `Claim` and `ImportItem`), writes the role may not make (see `accessTo`),
 *   moving a reply to another review, relations in `data` (a `connect` can attach or move
 *   another restaurant's row; set foreign keys as columns instead), and any operation not
 *   listed above.
 *
 * Not checked: `include` and `select` read related rows unscoped, so don't reach another
 * restaurant through a shared table. Never include or select `claims`, `reviewedClaims`,
 * `importItems` or `importRuns`: they reach the refused tables, and through `ImportRun`
 * every restaurant's import logs. Row-level security backs up the private tables.
 */
export function scopeArgs(
  model: string,
  operation: string,
  args: unknown,
  scope: TenantScope,
): Row {
  const resolved = resolveScope(scope);
  const rule = ruleFor(model, resolved);
  if (args !== undefined && !isRow(args)) {
    throw new TenantScopeError(
      `${model}.${operation} needs an arguments object`,
    );
  }
  const scoped: Row = { ...args };
  const refuse = () =>
    new TenantScopeError(
      `${model}.${operation} isn't allowed on ${resolved.branchId === null ? 'a tenant' : "a manager's"} client`,
    );

  if (READS.has(operation)) {
    scoped.where = withScope(scoped.where, rule.where);
  } else if (UPDATES.has(operation)) {
    if (!rule.canUpdate) throw refuse();
    scoped.where = withScope(scoped.where, rule.where);
    scoped.data = checkedChanges(model, scoped.data, rule);
  } else if (DELETES.has(operation)) {
    if (!rule.canDelete) throw refuse();
    scoped.where = withScope(scoped.where, rule.where);
  } else if (CREATES.has(operation)) {
    if (!rule.canCreate) throw refuse();
    const data: unknown = scoped.data;
    scoped.data = Array.isArray(data)
      ? data.map((row: unknown) => newRow(model, row, rule))
      : newRow(model, data, rule);
  } else if (operation === 'upsert') {
    if (!rule.canCreate || !rule.canUpdate) throw refuse();
    scoped.where = withScope(scoped.where, rule.where);
    scoped.create = newRow(model, scoped.create, rule);
    scoped.update = checkedChanges(model, scoped.update, rule);
  } else {
    throw new TenantScopeError(
      `${model}.${operation} isn't supported on a tenant client`,
    );
  }
  return scoped;
}

export interface QueryParams {
  model?: string;
  operation: string;
  args: unknown;
  query: (args: Row) => Promise<unknown>;
}

/** Runs one query from a tenant client: scoped, or refused. */
export async function runScoped(
  { model, operation, args, query }: QueryParams,
  scope: TenantScope,
  countReviews: CountReviews,
): Promise<unknown> {
  if (!model) {
    throw new TenantScopeError(
      `${operation} runs raw SQL, which a tenant client can't scope: use PrismaService and filter by restaurantId yourself`,
    );
  }
  const scoped = scopeArgs(model, operation, args, scope);
  const { restaurantId, branchId } = resolveScope(scope);
  const creates = CREATES.has(operation) || operation === 'upsert';
  if (model === 'ReviewReply' && branchId !== null && creates) {
    // A reply has no branchId column, so check its review's branch here. The lookup
    // runs outside the caller's transaction (an extension can't reach it), which is
    // safe: no tenant client can create a review or move one to another branch.
    const reviewIds = [...new Set(replyReviewIds(operation, scoped))];
    const found = await countReviews({
      id: { in: reviewIds },
      restaurantId,
      branchId,
    });
    if (found !== reviewIds.length) {
      throw new TenantScopeError(
        "A manager's client can only reply to its own branch's reviews",
      );
    }
  }
  return query(scoped);
}

/**
 * Who a tenant client acts for in row-level security: the restaurant, or the
 * admin editing it, who then never reaches its insights.
 */
export function callerOf(scope: TenantScope): Caller {
  const { restaurantId } = resolveScope(scope);
  const { adminId } = scope;
  if (adminId === undefined) return { restaurantId };
  if (typeof adminId !== 'string' || adminId === '') {
    throw new TenantScopeError('adminId must be a non-empty string');
  }
  return { userId: adminId };
}

function resolveScope(scope: TenantScope): ResolvedScope {
  // Checked at runtime too: a job payload without restaurantId would otherwise become
  // `where: { restaurantId: undefined }`, which Prisma reads as "every restaurant".
  if (typeof scope !== 'object' || scope === null) {
    throw new TenantScopeError('A tenant client needs a scope');
  }
  const { restaurantId } = scope;
  const branchId = scope.branchId ?? null;
  if (typeof restaurantId !== 'string' || restaurantId === '') {
    throw new TenantScopeError('A tenant client needs a restaurantId');
  }
  if (branchId !== null && (typeof branchId !== 'string' || branchId === '')) {
    throw new TenantScopeError('branchId must be a non-empty string or null');
  }
  return { restaurantId, branchId };
}

function ruleFor(model: string, scope: ResolvedScope): Rule {
  const columns = COLUMNS.get(model);
  if (!columns) {
    throw new TenantScopeError(`Unknown model ${model}`);
  }
  return {
    columns,
    ...reachOf(model, columns, scope),
    ...accessTo(model, scope.branchId !== null),
    // A reply answers one review for good
    locked: model === 'ReviewReply' ? ['reviewId'] : [],
  };
}

/**
 * Tables that name a restaurant but aren't its data: claimants send claims and admins
 * decide them; admins run imports and read their logs.
 */
const NOT_TENANT_DATA: ReadonlySet<string> = new Set(['Claim', 'ImportItem']);

/** The rows a client reaches, and the columns that keep them within its reach. */
function reachOf(
  model: string,
  columns: ReadonlySet<string>,
  { restaurantId, branchId }: ResolvedScope,
): Pick<Rule, 'where' | 'fixed'> {
  if (model === 'Restaurant') {
    // The tenant itself. A new id would cascade into every restaurantId, so it's fixed too
    return { where: { id: restaurantId }, fixed: { id: restaurantId } };
  }
  if (!columns.has('restaurantId')) {
    throw new TenantScopeError(
      `${model} has no restaurantId, so a tenant client can't scope it: use PrismaService`,
    );
  }
  if (NOT_TENANT_DATA.has(model)) {
    throw new TenantScopeError(
      `${model} isn't the restaurant's own data, so a tenant client can't use it: use PrismaService`,
    );
  }
  if (branchId === null) {
    return { where: { restaurantId }, fixed: { restaurantId } };
  }
  if (model === 'Branch') {
    return {
      where: { restaurantId, id: branchId },
      fixed: { restaurantId, id: branchId },
    };
  }
  if (columns.has('branchId')) {
    return {
      where: { restaurantId, branchId },
      fixed: { restaurantId, branchId },
    };
  }
  if (model === 'ReviewReply') {
    // A reply's branch is its review's. New replies are checked in runScoped.
    return {
      where: { restaurantId, review: { branchId } },
      fixed: { restaurantId },
    };
  }
  throw new TenantScopeError(
    `${model} isn't stored per branch, so a manager's client can't scope it`,
  );
}

/** What the restaurant's staff may do to a table. Tenant jobs get the same rules. */
function accessTo(model: string, isManager: boolean): Access {
  switch (model) {
    case 'Restaurant':
      // Imports and the seed create it; only its owner changes it
      return { canCreate: false, canUpdate: !isManager, canDelete: false };
    case 'Branch':
      // Archived, never deleted: a delete would take its reviews with it
      return { canCreate: !isManager, canUpdate: true, canDelete: false };
    case 'Review':
      // Staff can only reply and report: authors edit and delete, admins hide
      return READ_ONLY;
    case 'Membership':
      // Managing the staff is the owner's job
      return isManager ? READ_ONLY : READ_WRITE;
    default:
      return READ_WRITE;
  }
}

function isRow(value: unknown): value is Row {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** The caller's where clause with the scope added; never replaces their conditions. */
function withScope(where: unknown, scope: Row): Row {
  if (where === undefined) {
    return { AND: [scope] };
  }
  if (!isRow(where)) {
    throw new TenantScopeError('where must be an object');
  }
  const and: unknown[] =
    where.AND === undefined
      ? []
      : Array.isArray(where.AND)
        ? where.AND
        : [where.AND];
  return { ...where, AND: [...and, scope] };
}

/** Only the model's own columns: a nested write could attach another restaurant's rows. */
function checkColumns(model: string, data: Row, rule: Rule): void {
  for (const [key, value] of Object.entries(data)) {
    if (value !== undefined && !rule.columns.has(key)) {
      throw new TenantScopeError(
        `${model}.${key} is a nested write, which a tenant client can't scope: set foreign keys as columns and write related rows on their own`,
      );
    }
  }
}

function newRow(model: string, data: unknown, rule: Rule): Row {
  if (!isRow(data)) {
    throw new TenantScopeError(`${model}: each new row must be an object`);
  }
  checkColumns(model, data, rule);
  for (const [column, value] of Object.entries(rule.fixed)) {
    if (data[column] !== undefined && data[column] !== value) {
      throw new TenantScopeError(
        `${model}.${column} is outside the tenant client's scope`,
      );
    }
  }
  return { ...data, ...rule.fixed };
}

function checkedChanges(model: string, data: unknown, rule: Rule): Row {
  if (!isRow(data)) {
    throw new TenantScopeError(`${model}: update data must be an object`);
  }
  checkColumns(model, data, rule);
  for (const [column, value] of Object.entries(rule.fixed)) {
    const change = data[column];
    const next = isRow(change) && 'set' in change ? change.set : change;
    if (next !== undefined && next !== value) {
      throw new TenantScopeError(
        `${model}.${column} can't be changed by a tenant client`,
      );
    }
  }
  for (const column of rule.locked) {
    if (data[column] !== undefined) {
      throw new TenantScopeError(
        `${model}.${column} can't be changed by a tenant client`,
      );
    }
  }
  return data;
}

function replyReviewIds(operation: string, args: Row): string[] {
  const data: unknown = operation === 'upsert' ? args.create : args.data;
  const rows: unknown[] = Array.isArray(data) ? data : [data];
  return rows.map((row) => {
    const reviewId = isRow(row) ? row.reviewId : undefined;
    if (typeof reviewId !== 'string') {
      throw new TenantScopeError('ReviewReply.reviewId must be set');
    }
    return reviewId;
  });
}
