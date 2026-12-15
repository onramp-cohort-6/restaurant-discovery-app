import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { PrismaClient, PrismaPg } from '@repo/db';
import { tenantScopeExtension, type TenantScope } from './tenant-scope';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
  constructor() {
    const adapter = new PrismaPg({
      connectionString: process.env.DATABASE_URL,
    });

    super({
      adapter,
    });
  }

  /**
   * A client that only reaches one restaurant's rows, and one branch's for a manager.
   * Use it for every owner-portal query and tenant job: pass the caller's membership,
   * or `{ restaurantId }` from the job. What it scopes and refuses: `tenant-scope.ts`.
   */
  forTenant(scope: TenantScope) {
    return this.$extends(
      tenantScopeExtension(scope, (where) => this.review.count({ where })),
    );
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}

export type TenantPrismaClient = ReturnType<PrismaService['forTenant']>;
