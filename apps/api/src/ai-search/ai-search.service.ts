import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  AI_SEARCH_RESULT_LIMIT,
  type AiSearchFilters,
  type AiSearchRelaxed,
  type AiSearchResponse,
} from '@repo/contracts';
import type { User } from '@repo/db';
import { AiService } from '../ai/ai.service';
import type { BranchSearchRow } from '../branches/branch-search.query';
import { BranchesService } from '../branches/branches.service';
import { CatalogueService } from '../catalogue/catalogue.service';
import { VectorSearchService } from '../embeddings/vector-search.service';
import {
  FILTERS_INSTRUCTIONS,
  llmFiltersSchema,
  relaxations,
  toBranchQuery,
  toFilters,
} from './ai-search-filters';
import { AiSearchQuotaService } from './ai-search-quota.service';
import {
  AI_SEARCH_MAX_CANDIDATES,
  EMBED_REQUEST,
  FILTERS_REQUEST,
} from './ai-search.constants';

interface Candidates {
  rows: BranchSearchRow[];
  relaxed: AiSearchRelaxed | null;
}

/**
 * Diner search: the AI turns the sentence into filters, SQL finds the branches
 * that match and their vectors rank them. Reads public branch data across all
 * restaurants, like browse.
 */
@Injectable()
export class AiSearchService {
  private readonly logger = new Logger(AiSearchService.name);

  constructor(
    private readonly ai: AiService,
    private readonly quota: AiSearchQuotaService,
    private readonly catalogue: CatalogueService,
    private readonly branches: BranchesService,
    private readonly vectorSearch: VectorSearchService,
  ) {}

  async search(
    user: Pick<User, 'id' | 'role'>,
    query: string,
    now: Date = new Date(),
  ): Promise<AiSearchResponse> {
    if (!this.ai.isEnabled) {
      throw new ServiceUnavailableException('AI features are turned off.');
    }
    const use =
      user.role === 'SUPER_ADMIN' ? null : await this.quota.use(user.id, now);
    try {
      const results = await this.run(query, now);
      return { ...results, remainingToday: use?.remaining ?? null };
    } catch (error) {
      if (use) await this.quota.giveBack(use.key);
      throw error;
    }
  }

  private async run(
    query: string,
    now: Date,
  ): Promise<Omit<AiSearchResponse, 'remainingToday'>> {
    const options = await this.catalogue.getOptions();
    const [llmFilters, [vector]] = await Promise.all([
      this.ai.extract(
        {
          name: 'search_filters',
          schema: llmFiltersSchema(options),
          instructions: FILTERS_INSTRUCTIONS,
          input: query,
        },
        FILTERS_REQUEST,
      ),
      this.ai.embed([query], EMBED_REQUEST),
    ]);
    const filters = toFilters(llmFilters);

    const { rows, relaxed } = await this.findCandidates(filters, now);
    const best = await this.rank(rows, vector!);
    this.logger.debug(
      `AI search ranked ${rows.length} branches, relaxed: ${relaxed ?? 'nothing'}`,
    );
    return { items: await this.branches.loadCards(best), filters, relaxed };
  }

  private async findCandidates(
    filters: AiSearchFilters,
    now: Date,
  ): Promise<Candidates> {
    const find = (wanted: AiSearchFilters) =>
      this.branches.findMatches(
        toBranchQuery(wanted),
        AI_SEARCH_MAX_CANDIDATES,
        now,
      );

    const rows = await find(filters);
    if (rows.length) return { rows, relaxed: null };

    for (const option of relaxations(filters)) {
      const rows = await find(option.filters);
      if (rows.length) return { rows, relaxed: option.relaxed };
    }
    return { rows: [], relaxed: null };
  }

  // Nearest first. A branch whose vector isn't built yet can't be ranked, so
  // those only fill the places left, best rated first (the SQL's order).
  private async rank(
    rows: BranchSearchRow[],
    vector: number[],
  ): Promise<BranchSearchRow[]> {
    const nearest = await this.vectorSearch.search({ kind: 'public' }, vector, {
      limit: AI_SEARCH_RESULT_LIMIT,
      ids: rows.map(({ id }) => id),
    });
    const byId = new Map(rows.map((row) => [row.id, row]));
    const ranked = nearest.flatMap(({ id }) => byId.get(id) ?? []);
    return [...new Set([...ranked, ...rows])].slice(0, AI_SEARCH_RESULT_LIMIT);
  }
}
