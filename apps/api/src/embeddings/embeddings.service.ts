import { createHash, randomUUID } from 'node:crypto';
import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import type { Queue } from 'bullmq';
import type { Prisma } from '@repo/db';
import { PrismaService } from '../database/prisma.service';
import { EMBEDDING_MODEL } from '../ai/ai.constants';
import { AiService } from '../ai/ai.service';
import { branchDocumentSelect, buildBranchDocument } from './branch-document';
import {
  EMBEDDINGS_JOBS,
  EMBEDDINGS_QUEUE,
  type EmbedBranchJobData,
} from './embeddings.constants';
import { toVectorLiteral } from './vector-literal';

export type EmbedBranchResult = 'embedded' | 'unchanged' | 'removed' | 'stale';

const hashOf = (document: string) =>
  createHash('sha256').update(document).digest('hex');

/**
 * Keeps BranchEmbedding in step with the public branch page. Call
 * `queueBranch()` after any change to what that page shows.
 */
@Injectable()
export class EmbeddingsService {
  private readonly logger = new Logger(EmbeddingsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly ai: AiService,
    @InjectQueue(EMBEDDINGS_QUEUE)
    private readonly queue: Queue<EmbedBranchJobData>,
  ) {}

  /**
   * Queues a refresh of one branch's vector. Call it after the change has
   * committed: the job reads the branch as it is when it runs. Does nothing
   * while AI is turned off.
   */
  async queueBranch(branchId: string, restaurantId: string): Promise<void> {
    if (!this.ai.isEnabled) return;
    await this.queue.add(EMBEDDINGS_JOBS.EMBED_BRANCH, {
      branchId,
      restaurantId,
    });
  }

  /**
   * Queues every live branch, and every archived branch that still has a
   * vector (one archived without a job would otherwise keep it): its job
   * deletes the vector under the branch lock, unless the branch was restored
   * meanwhile. Unchanged branches cost nothing.
   */
  async queueAllBranches(): Promise<number> {
    if (!this.ai.isEnabled) return 0;
    return this.queueBranches({
      OR: [{ archivedAt: null }, { embedding: { isNot: null } }],
    });
  }

  /**
   * Queues every live branch of one restaurant. Call it after a committed
   * change to the restaurant's name, description or cuisine, which every
   * branch's text includes.
   */
  async queueRestaurant(restaurantId: string): Promise<number> {
    if (!this.ai.isEnabled) return 0;
    return this.queueBranches({ restaurantId, archivedAt: null });
  }

  /**
   * The public page text of these branches by ID, the same text their vectors
   * are made from. Archived branches are left out.
   */
  async branchDocuments(ids: string[]): Promise<Map<string, string>> {
    const branches = await this.prisma.branch.findMany({
      where: { id: { in: ids }, archivedAt: null },
      select: { id: true, ...branchDocumentSelect },
    });
    return new Map(
      branches.map((branch) => [branch.id, buildBranchDocument(branch)]),
    );
  }

  private async queueBranches(where: Prisma.BranchWhereInput): Promise<number> {
    const branches = await this.prisma.branch.findMany({
      where,
      select: { id: true, restaurantId: true },
    });
    if (branches.length === 0) return 0;
    await this.queue.addBulk(
      branches.map(({ id, restaurantId }) => ({
        name: EMBEDDINGS_JOBS.EMBED_BRANCH,
        data: { branchId: id, restaurantId },
      })),
    );
    return branches.length;
  }

  /**
   * Run by the job. Embeds the branch's current page text, skips OpenAI when
   * that text hasn't changed, and removes the vector of an archived or deleted
   * branch so search can't return it.
   *
   * OpenAI is called outside any transaction. The save then locks the branch
   * row, the lock every review write takes, and rebuilds the text: if it
   * changed meanwhile (a moderated review deleted the summary, an edit, a
   * newer job), the old vector is not saved and the branch is queued again.
   */
  async embedBranch({
    branchId,
    restaurantId,
  }: EmbedBranchJobData): Promise<EmbedBranchResult> {
    const branch = await this.prisma.branch.findFirst({
      where: { id: branchId, restaurantId },
      select: {
        ...branchDocumentSelect,
        embedding: { select: { sourceHash: true, model: true } },
      },
    });

    if (!branch || branch.archivedAt) {
      return this.removeEmbedding(branchId, restaurantId);
    }

    const document = buildBranchDocument(branch);
    const sourceHash = hashOf(document);
    if (
      branch.embedding?.sourceHash === sourceHash &&
      branch.embedding.model === EMBEDDING_MODEL
    ) {
      return 'unchanged';
    }

    const [vector] = await this.ai.embed([document]);
    if (!vector) throw new Error('No embedding returned.');

    const saved = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`
        SELECT "id" FROM "Branch"
        WHERE "id" = ${branchId} AND "restaurantId" = ${restaurantId}
        FOR UPDATE`;
      const current = await tx.branch.findFirst({
        where: { id: branchId, restaurantId },
        select: branchDocumentSelect,
      });
      if (
        !current ||
        current.archivedAt ||
        hashOf(buildBranchDocument(current)) !== sourceHash
      ) {
        return false;
      }

      // Raw SQL: Prisma can't write a vector column
      await tx.$executeRaw`
        INSERT INTO "BranchEmbedding"
          ("id", "branchId", "restaurantId", "embedding", "sourceHash", "model", "updatedAt")
        VALUES
          (${randomUUID()}, ${branchId}, ${restaurantId}, ${toVectorLiteral(vector)}::vector,
           ${sourceHash}, ${EMBEDDING_MODEL}, now())
        ON CONFLICT ("branchId", "restaurantId") DO UPDATE SET
          "embedding" = EXCLUDED."embedding",
          "sourceHash" = EXCLUDED."sourceHash",
          "model" = EXCLUDED."model",
          "updatedAt" = now()`;

      return true;
    });

    if (!saved) {
      this.logger.log(
        `Branch ${branchId} changed while embedding; queued again`,
      );
      await this.queueBranch(branchId, restaurantId);
      return 'stale';
    }

    this.logger.log(`Embedded branch ${branchId}`);
    return 'embedded';
  }

  /**
   * Deletes the vector of a branch read as archived or deleted. Locks the
   * branch row and reads it again first: if the owner restored it meanwhile,
   * the restore's own job may already have kept the vector, so it stays and
   * the branch is queued again.
   */
  private async removeEmbedding(
    branchId: string,
    restaurantId: string,
  ): Promise<EmbedBranchResult> {
    const removed = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`
        SELECT "id" FROM "Branch"
        WHERE "id" = ${branchId} AND "restaurantId" = ${restaurantId}
        FOR UPDATE`;
      const current = await tx.branch.findFirst({
        where: { id: branchId, restaurantId },
        select: { archivedAt: true },
      });
      if (current && !current.archivedAt) return false;

      await tx.branchEmbedding.deleteMany({
        where: { branchId, restaurantId },
      });
      return true;
    });

    if (!removed) {
      this.logger.log(
        `Branch ${branchId} restored before removal; queued again`,
      );
      await this.queueBranch(branchId, restaurantId);
      return 'stale';
    }

    return 'removed';
  }
}
