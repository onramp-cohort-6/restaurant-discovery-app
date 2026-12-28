import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Prisma, PrismaClient, PrismaPg } from '@repo/db';
import { callerSql, type Caller } from './caller';
import {
  callerOf,
  runScoped,
  type QueryParams,
  type TenantScope,
} from './tenant-scope';

interface TransactionOptions {
  maxWait?: number;
  timeout?: number;
}

/**
 * A client whose every query and transaction runs for one caller. It has no
 * batch `$transaction([...])`: each query in the array would already be a
 * transaction of its own.
 */
export type CallerPrismaClient = Prisma.TransactionClient & {
  $transaction<T>(
    run: (tx: Prisma.TransactionClient) => Promise<T>,
    options?: TransactionOptions,
  ): Promise<T>;
};

export type TenantPrismaClient = CallerPrismaClient;

/**
 * Connects as the restricted role (APP_DATABASE_URL), so row-level security
 * applies: on this client, `Membership`, `ReviewEmbedding`, `ReviewMention` and
 * `BranchInsight` are empty, also when another table's query reaches them
 * through a relation. Read and write them through `actingAs()` or `forTenant()`.
 */
@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  constructor() {
    const adapter = new PrismaPg({
      connectionString: process.env.APP_DATABASE_URL,
    });

    super({
      adapter,
      // actingAs() and forTenant() run every query in a transaction, and Prisma
      // gives up on one that can't start within 2 seconds. A plain query waits
      // for a free connection, so let these wait longer too.
      transactionOptions: { maxWait: 10_000 },
    });
  }

  /** Stops the API when row-level security wouldn't apply to its connection. */
  async onModuleInit() {
    const [row] = await this.$queryRaw<[{ active: boolean }]>`
      SELECT row_security_active('"Membership"'::regclass)
         AND row_security_active('"ReviewEmbedding"'::regclass)
         AND row_security_active('"ReviewMention"'::regclass)
         AND row_security_active('"BranchInsight"'::regclass) AS active`.catch(
      (error: unknown) => {
        throw new Error(
          "The API can't connect to the database with APP_DATABASE_URL. If the database is running, run `npm run setup` to update it and its restricted role.",
          { cause: error },
        );
      },
    );
    if (!row.active) {
      throw new Error(
        'Row-level security is off for APP_DATABASE_URL: it must be the restricted role from .env.example, not the owner, and the migrations must be applied (`npm run setup`).',
      );
    }
  }

  /**
   * A client that acts for one person or one restaurant, so row-level security
   * knows which private rows to show. It doesn't filter anything else: keep
   * `restaurantId` in every where clause, or use `forTenant()`.
   */
  actingAs(caller: Caller): CallerPrismaClient {
    const context = callerSql(caller);
    return this.$extends({
      query: {
        $allOperations: ({ args, query }) => this.runFor(context, query(args)),
      },
      client: {
        $transaction: <T>(
          run: (tx: Prisma.TransactionClient) => Promise<T>,
          options?: TransactionOptions,
        ) =>
          this.$transaction(async (tx) => {
            await tx.$executeRaw(context);
            return run(tx);
          }, options),
      },
    }) as unknown as CallerPrismaClient;
  }

  /**
   * A client that only reaches one restaurant's rows, and one branch's for a manager.
   * Use it for every owner-portal query and tenant job: pass the caller's membership,
   * or `{ restaurantId }` from the job. What it scopes and refuses: `tenant-scope.ts`.
   * It also acts for the restaurant, or for the admin when the scope is an admin's.
   */
  forTenant(scope: TenantScope): TenantPrismaClient {
    // Checks the scope now, so a bad one fails where the client is made
    const context = callerSql(callerOf(scope));
    const scoped = (params: QueryParams) =>
      runScoped(params, scope, (where) => this.review.count({ where }));

    return this.$extends({
      name: 'tenantScope',
      query: {
        $allOperations: ({ model, operation, args, query }) =>
          scoped({
            model,
            operation,
            args,
            query: (scopedArgs) =>
              this.runFor(context, query(scopedArgs as typeof args)),
          }),
      },
      client: {
        $transaction: <T>(
          run: (tx: Prisma.TransactionClient) => Promise<T>,
          options?: TransactionOptions,
        ) => {
          // Its own client per transaction: the first statement names the
          // caller, and raw SQL is refused from then on
          let opened = false;
          const client = this.$extends({
            name: 'tenantScopeTransaction',
            query: {
              $allOperations: ({ model, operation, args, query }) =>
                opened
                  ? scoped({
                      model,
                      operation,
                      args,
                      query: (scopedArgs) => query(scopedArgs as typeof args),
                    })
                  : query(args),
            },
          });
          return client.$transaction(async (tx) => {
            await tx.$executeRaw(context);
            opened = true;
            return run(tx as unknown as Prisma.TransactionClient);
          }, options);
        },
      },
    }) as unknown as TenantPrismaClient;
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }

  /** One query, in a transaction that first says who is asking. */
  private async runFor(context: Prisma.Sql, query: unknown): Promise<unknown> {
    const [, result] = await this.$transaction([
      this.$executeRaw(context),
      query as Prisma.PrismaPromise<unknown>,
    ]);
    return result;
  }
}
