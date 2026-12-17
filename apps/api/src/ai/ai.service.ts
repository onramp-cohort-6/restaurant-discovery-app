import {
  Inject,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import OpenAI from 'openai';
import {
  EMBEDDING_DIMENSIONS,
  EMBEDDING_MODEL,
  OPENAI_CLIENT,
} from './ai.constants';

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
   * off or OpenAI can't answer, so a queued job fails and is retried.
   */
  async embed(texts: string[]): Promise<number[][]> {
    if (!this.client) {
      throw new ServiceUnavailableException('AI features are turned off.');
    }
    if (texts.length === 0) return [];

    const vectors = await this.requestEmbeddings(this.client, texts);

    // A missing or misplaced vector would be stored on the wrong row
    if (
      vectors.length !== texts.length ||
      vectors.some((vector) => vector.length !== EMBEDDING_DIMENSIONS)
    ) {
      throw new Error('OpenAI returned unexpected embeddings.');
    }
    return vectors;
  }

  private async requestEmbeddings(
    client: OpenAI,
    texts: string[],
  ): Promise<number[][]> {
    try {
      const { data } = await client.embeddings.create({
        model: EMBEDDING_MODEL,
        input: texts,
      });
      return [...data]
        .sort((a, b) => a.index - b.index)
        .map(({ embedding }) => embedding);
    } catch (error) {
      if (!(error instanceof OpenAI.APIError)) throw error;
      // Not error.message: it can quote part of the API key
      this.logger.error(
        `OpenAI embeddings request failed: status ${error.status ?? 'none'}, code ${error.code ?? 'none'}`,
      );
      throw new ServiceUnavailableException(
        'AI is temporarily unavailable. Try again in a moment.',
      );
    }
  }
}
