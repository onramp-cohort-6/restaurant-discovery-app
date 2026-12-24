import {
  Inject,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import OpenAI from 'openai';
import { zodTextFormat } from 'openai/helpers/zod';
import type { z } from 'zod';
import { AiRequestRejectedException } from './ai-request-rejected.exception';
import {
  AI_MAX_RETRIES,
  AI_TIMEOUT_MS,
  CHAT_MODEL,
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

export interface AiExtraction<T extends z.ZodType> {
  /** Names the schema for the model, e.g. `search_filters` */
  name: string;
  /** What to answer with. Every field is required: use nullable, not optional */
  schema: T;
  /** Ours. Text from users goes in `input`, never here */
  instructions: string;
  input: string;
}

// Worth sending again: no response at all (connection error or timeout), and
// the statuses the SDK itself retries
function isTemporary({ status }: { status?: number }): boolean {
  return (
    status === undefined || [408, 409, 429].includes(status) || status >= 500
  );
}

// A refused or cut-off answer isn't JSON
function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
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
    const client = this.requireClient();
    if (texts.length === 0) return [];

    const { data: items } = await this.send('embeddings', options, (request) =>
      client.embeddings.create(
        { model: EMBEDDING_MODEL, input: texts },
        request,
      ),
    );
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

  /**
   * Reads structured data out of a text. The answer is checked against the
   * schema: one that doesn't fit throws a 503, like any other failed answer.
   */
  async extract<T extends z.ZodType>(
    { name, schema, instructions, input }: AiExtraction<T>,
    options: AiRequestOptions = {},
  ): Promise<z.infer<T>> {
    const client = this.requireClient();
    const response = await this.send('extraction', options, (request) =>
      client.responses.create(
        {
          model: CHAT_MODEL,
          instructions,
          input,
          text: { format: zodTextFormat(schema, name) },
          reasoning: { effort: 'none' },
          max_output_tokens: 1_000,
          store: false,
        },
        request,
      ),
    );

    const result = schema.safeParse(parseJson(response.output_text));
    if (!result.success) {
      this.logger.error(
        `OpenAI returned an answer that doesn't fit ${name} (status ${response.status ?? 'none'})`,
      );
      throw new ServiceUnavailableException(TEMPORARILY_UNAVAILABLE);
    }
    return result.data;
  }

  private requireClient(): OpenAI {
    if (!this.client) {
      throw new ServiceUnavailableException('AI features are turned off.');
    }
    return this.client;
  }

  private async send<T>(
    what: string,
    {
      timeoutMs = AI_TIMEOUT_MS,
      maxRetries = AI_MAX_RETRIES,
    }: AiRequestOptions,
    call: (request: { timeout: number; maxRetries: number }) => Promise<T>,
  ): Promise<T> {
    try {
      return await call({ timeout: timeoutMs, maxRetries });
    } catch (error) {
      if (!(error instanceof OpenAI.APIError)) throw error;
      // Not error.message: it can quote part of the API key
      this.logger.error(
        `OpenAI ${what} request failed: status ${error.status ?? 'none'}, code ${error.code ?? 'none'}`,
      );
      throw isTemporary(error)
        ? new ServiceUnavailableException(TEMPORARILY_UNAVAILABLE)
        : new AiRequestRejectedException();
    }
  }
}
