import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  AI_SEARCH_RESULT_LIMIT,
  type AiSearchFilters,
  type AiSearchQuotaResponse,
  type AiSearchRelaxed,
  type AiSearchRequest,
  type AiSearchResponse,
  type AiSearchResult,
  type BranchCard,
  type CatalogueOptionsResponse,
} from '@repo/contracts';
import type { User } from '@repo/db';
import { AiService } from '../ai/ai.service';
import type { BranchSearchRow } from '../branches/branch-search.query';
import { BranchesService } from '../branches/branches.service';
import { CatalogueService } from '../catalogue/catalogue.service';
import { EmbeddingsService } from '../embeddings/embeddings.service';
import { VectorSearchService } from '../embeddings/vector-search.service';
import {
  FILTERS_INSTRUCTIONS,
  llmFiltersSchema,
  REFINE_INSTRUCTIONS,
  refineInput,
  relaxations,
  toBranchQuery,
  toFilters,
  withoutOther,
} from './ai-search-filters';
import {
  llmReasonsSchema,
  REASONS_INSTRUCTIONS,
  reasonsInput,
  toReasons,
} from './ai-search-reasons';
import { AiSearchQuotaService } from './ai-search-quota.service';
import {
  AI_SEARCH_DAILY_LIMIT,
  AI_SEARCH_MAX_CANDIDATES,
  EMBED_REQUEST,
  FILTERS_REQUEST,
  REASONS_REQUEST,
} from './ai-search.constants';

interface Candidates {
  rows: BranchSearchRow[];
  applied: AiSearchFilters;
  relaxed: AiSearchRelaxed | null;
}

/**
 * Diner search: the AI turns the sentence into filters, SQL finds the branches
 * that match, their vectors rank them, and the AI says why each one fits. A
 * follow-up changes the filters the page sends back. Reads public branch data across all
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
    private readonly embeddings: EmbeddingsService,
    private readonly vectorSearch: VectorSearchService,
  ) {}

  async quotaFor(
    user: Pick<User, 'id' | 'role'>,
  ): Promise<AiSearchQuotaResponse> {
    const enabled = this.ai.isEnabled;
    if (user.role === 'SUPER_ADMIN') {
      return { enabled, dailyLimit: null, remainingToday: null };
    }
    return {
      enabled,
      dailyLimit: AI_SEARCH_DAILY_LIMIT,
      remainingToday: await this.quota.remaining(user.id),
    };
  }

  async search(
    user: Pick<User, 'id' | 'role'>,
    request: AiSearchRequest,
    now: Date = new Date(),
  ): Promise<AiSearchResponse> {
    if (!this.ai.isEnabled) {
      throw new ServiceUnavailableException('AI features are turned off.');
    }
    const use =
      user.role === 'SUPER_ADMIN' ? null : await this.quota.use(user.id, now);
    try {
      const results = await this.run(request, now);
      return { ...results, remainingToday: use?.remaining ?? null };
    } catch (error) {
      if (use) await this.quota.giveBack(use.key);
      throw error;
    }
  }

  private async run(
    request: AiSearchRequest,
    now: Date,
  ): Promise<Omit<AiSearchResponse, 'remainingToday'>> {
    const { query, earlier = [], refinement } = request;
    const said = [query, ...earlier, ...(refinement ? [refinement] : [])];

    const options = await this.catalogue.getOptions();
    const [filters, [vector]] = await Promise.all([
      this.readFilters(request, options),
      this.ai.embed([said.join('. ')], EMBED_REQUEST),
    ]);

    const { rows, applied, relaxed } = await this.findCandidates(filters, now);
    const best = await this.rank(rows, vector!);
    this.logger.debug(
      `AI search ranked ${rows.length} branches, relaxed: ${relaxed ?? 'nothing'}`,
    );
    const cards = await this.branches.loadCards(best);
    const items = await this.addReasons(request, filters, cards);
    return { items, filters, applied, relaxed };
  }

  private async readFilters(
    { query, filters, refinement, earlier = [], averagePrice }: AiSearchRequest,
    options: CatalogueOptionsResponse,
  ): Promise<AiSearchFilters> {
    // The diner changed the filters themselves: nothing for the AI to read
    if (filters && !refinement) return filters;

    const llmFilters = await this.ai.extract(
      {
        name: 'search_filters',
        // A follow-up may have to copy an "Other" the diner added
        schema: llmFiltersSchema(filters ? options : withoutOther(options)),
        ...(filters && refinement
          ? {
              instructions: REFINE_INSTRUCTIONS,
              input: refineInput(
                [query, ...earlier],
                filters,
                averagePrice ?? null,
                refinement,
              ),
            }
          : { instructions: FILTERS_INSTRUCTIONS, input: query }),
      },
      FILTERS_REQUEST,
    );
    return toFilters(llmFilters);
  }

  // Good results without reasons beat no results, so a failure here is only
  // logged
  private async addReasons(
    { query, filters: sent, refinement }: AiSearchRequest,
    filters: AiSearchFilters,
    cards: BranchCard[],
  ): Promise<AiSearchResult[]> {
    // Once the page sends filters, the first sentence may ask for something the
    // diner has since removed, and the reasons would complain about it
    const request = sent ? (refinement ?? null) : query;
    let reasons: (string | null)[] = [];
    if (cards.length) {
      try {
        const documents = await this.embeddings.branchDocuments(
          cards.map(({ id }) => id),
        );
        const answer = await this.ai.extract(
          {
            name: 'search_reasons',
            schema: llmReasonsSchema,
            instructions: REASONS_INSTRUCTIONS,
            input: reasonsInput(request, filters, cards, documents),
          },
          REASONS_REQUEST,
        );
        reasons = toReasons(answer, cards.length);
      } catch (error) {
        this.logger.warn(`AI search without reasons: ${String(error)}`);
      }
    }
    return cards.map((card, index) => ({
      ...card,
      reason: reasons[index] ?? null,
    }));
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
    if (rows.length) return { rows, applied: filters, relaxed: null };

    for (const option of relaxations(filters)) {
      const rows = await find(option.filters);
      if (rows.length) {
        return { rows, applied: option.filters, relaxed: option.relaxed };
      }
    }
    return { rows: [], applied: filters, relaxed: null };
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
