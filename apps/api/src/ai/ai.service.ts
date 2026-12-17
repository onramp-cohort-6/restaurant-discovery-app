import {
  Inject,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import OpenAI from 'openai';
import { AiRequestRejectedException } from './ai-request-rejected.exception';
import {
  AI_MAX_RETRIES,
  AI_TIMEOUT_MS,
  EMBEDDING_DIMENSIONS,
  EMBEDDING_MODEL,
  OPENAI_CLIENT,
} from './ai.constants';

const TEMPORARILY_UNAVAILABLE =
  'AI is temporarily unavailable. Try again in a moment.';

export interface AiRequestOptions {
  /** How long one attempt may take, in milliseconds. */
  timeoutMs?: number;
  /** How many times to try again after a temporary failure. */
  maxRetries?: number;
}

// Worth sending again: no response at all (connection error or timeout), and
// the statuses the SDK itself retries
function isTemporary({ status }: { status?: number }): boolean {
  return (
    status === undefined || [408, 409, 429].includes(status) || status >= 500
  );
}

/**
 * The only place that calls OpenAI. Without an OPENAI_API_KEY the app still
 * runs: check `isEnabled` to hide or skip an AI feature.
 */
@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);

  constructor(@Inject(OPENAI_CLIENT) private readonly client: OpenAI | null) {
    if (!client) {
      this.logger.warn('OPENAI_API_KEY is empty. AI features are turned off.');
    }
  }

  get isEnabled(): boolean {
    return this.client !== null;
  }

  /**
   * One vector per text, in the same order. Throws a 503 when AI is turned
   * off or OpenAI can't answer right now, so a queued job fails and is
   * retried, and AiRequestRejectedException when retrying can't help.
   */
  async embed(
    texts: string[],
    options: AiRequestOptions = {},
  ): Promise<number[][]> {
    if (!this.client) {
      throw new ServiceUnavailableException('AI features are turned off.');
    }
    if (texts.length === 0) return [];

    const items = await this.requestEmbeddings(this.client, texts, options);
    items.sort((a, b) => a.index - b.index);

    // Exactly one vector per text: a missing or repeated one would be stored
    // on the wrong row
    if (
      items.length !== texts.length ||
      items.some(
        ({ index, embedding }, position) =>
          index !== position || embedding.length !== EMBEDDING_DIMENSIONS,
      )
    ) {
      this.logger.error(
        `OpenAI returned a missing, repeated or wrong-sized embedding (${items.length} for ${texts.length} texts)`,
      );
      throw new ServiceUnavailableException(TEMPORARILY_UNAVAILABLE);
    }
    return items.map(({ embedding }) => embedding);
  }

  private async requestEmbeddings(
    client: OpenAI,
    texts: string[],
    {
      timeoutMs = AI_TIMEOUT_MS,
      maxRetries = AI_MAX_RETRIES,
    }: AiRequestOptions,
  ): Promise<OpenAI.Embedding[]> {
    try {
      const { data } = await client.embeddings.create(
        { model: EMBEDDING_MODEL, input: texts },
        { timeout: timeoutMs, maxRetries },
      );
      return data;
    } catch (error) {
      if (!(error instanceof OpenAI.APIError)) throw error;
      // Not error.message: it can quote part of the API key
      this.logger.error(
        `OpenAI embeddings request failed: status ${error.status ?? 'none'}, code ${error.code ?? 'none'}`,
      );
      throw isTemporary(error)
        ? new ServiceUnavailableException(TEMPORARILY_UNAVAILABLE)
        : new AiRequestRejectedException();
    }
  }
}
