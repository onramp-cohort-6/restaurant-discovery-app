import { createHash, randomUUID } from 'node:crypto';
import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import type { Queue } from 'bullmq';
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

export type EmbedBranchResult = 'embedded' | 'unchanged' | 'removed';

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

  /** Queues every branch that isn't archived; unchanged ones cost nothing */
  async queueAllBranches(): Promise<number> {
    if (!this.ai.isEnabled) return 0;
    const branches = await this.prisma.branch.findMany({
      where: { archivedAt: null },
      select: { id: true, restaurantId: true },
    });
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
      await this.prisma.branchEmbedding.deleteMany({
        where: { branchId, restaurantId },
      });
      return 'removed';
    }

    const document = buildBranchDocument(branch);
    const sourceHash = createHash('sha256').update(document).digest('hex');
    if (
      branch.embedding?.sourceHash === sourceHash &&
      branch.embedding.model === EMBEDDING_MODEL
    ) {
      return 'unchanged';
    }

    const [vector] = await this.ai.embed([document]);
    if (!vector) throw new Error('No embedding returned.');

    // Raw SQL: Prisma can't write a vector column
    await this.prisma.$executeRaw`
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

    this.logger.log(`Embedded branch ${branchId}`);
    return 'embedded';
  }
}
