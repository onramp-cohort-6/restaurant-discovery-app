import { Logger, ServiceUnavailableException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import OpenAI from 'openai';
import { z } from 'zod';
import { AiRequestRejectedException } from './ai-request-rejected.exception';
import { EMBEDDING_DIMENSIONS, OPENAI_CLIENT } from './ai.constants';
import { AiService } from './ai.service';

// Never calls OpenAI: the client is a mock
describe('AiService', () => {
  const create = jest.fn();
  const vector = (value: number) =>
    Array<number>(EMBEDDING_DIMENSIONS).fill(value);
  let logError: jest.SpyInstance;

  async function build(client: unknown = { embeddings: { create } }) {
    const module = await Test.createTestingModule({
      providers: [AiService, { provide: OPENAI_CLIENT, useValue: client }],
    }).compile();
    return module.get(AiService);
  }

  beforeEach(() => {
    jest.resetAllMocks();
    jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    logError = jest.spyOn(Logger.prototype, 'error').mockImplementation();
  });

  it('returns one 1,536-number vector per text, in order', async () => {
    create.mockResolvedValue({
      data: [
        { index: 1, embedding: vector(2) },
        { index: 0, embedding: vector(1) },
      ],
    });
    const service = await build();

    expect(service.isEnabled).toBe(true);
    await expect(service.embed(['first', 'second'])).resolves.toEqual([
      vector(1),
      vector(2),
    ]);
    expect(create).toHaveBeenCalledWith(
      { model: 'text-embedding-3-small', input: ['first', 'second'] },
      { timeout: 15_000, maxRetries: 2 },
    );
  });

  it('lets the caller choose the timeout and retries', async () => {
    create.mockResolvedValue({ data: [{ index: 0, embedding: vector(1) }] });
    const service = await build();

    await service.embed(['query'], { timeoutMs: 3_000, maxRetries: 0 });
    expect(create).toHaveBeenCalledWith(expect.anything(), {
      timeout: 3_000,
      maxRetries: 0,
    });
  });

  it('does not call OpenAI without texts', async () => {
    const service = await build();
    await expect(service.embed([])).resolves.toEqual([]);
    expect(create).not.toHaveBeenCalled();
  });

  it('is turned off without an API key', async () => {
    const service = await build(null);
    expect(service.isEnabled).toBe(false);
    await expect(service.embed(['text'])).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });

  it.each([
    ['a missing vector', [{ index: 0, embedding: vector(1) }]],
    [
      'a repeated position',
      [
        { index: 0, embedding: vector(1) },
        { index: 0, embedding: vector(2) },
      ],
    ],
    [
      'a position out of range',
      [
        { index: 1, embedding: vector(1) },
        { index: 2, embedding: vector(2) },
      ],
    ],
    [
      'a vector of the wrong size',
      [
        { index: 0, embedding: vector(1) },
        { index: 1, embedding: [1, 2, 3] },
      ],
    ],
  ])('answers 503 for %s', async (_name, data) => {
    create.mockResolvedValue({ data });
    const service = await build();
    await expect(service.embed(['first', 'second'])).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
    expect(logError).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['a timeout', new OpenAI.APIConnectionTimeoutError()],
    ['a connection error', new OpenAI.APIConnectionError({})],
    ...[408, 409, 429, 500, 503].map((status): [string, Error] => [
      `status ${status}`,
      OpenAI.APIError.generate(status, {}, undefined, new Headers()),
    ]),
  ])('answers 503, which a job retries, for %s', async (_name, error) => {
    create.mockRejectedValue(error);
    const service = await build();
    await expect(service.embed(['text'])).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });

  it.each([400, 401, 403, 404, 422])(
    'rejects the request for good for status %i',
    async (status) => {
      create.mockRejectedValue(
        OpenAI.APIError.generate(status, {}, undefined, new Headers()),
      );
      const service = await build();
      await expect(service.embed(['text'])).rejects.toBeInstanceOf(
        AiRequestRejectedException,
      );
    },
  );

  it('does not log the key when OpenAI fails', async () => {
    create.mockRejectedValue(
      new OpenAI.AuthenticationError(
        401,
        { code: 'invalid_api_key', message: 'Incorrect API key: sk-secret' },
        undefined,
        new Headers(),
      ),
    );
    const service = await build();

    await expect(service.embed(['text'])).rejects.toBeInstanceOf(
      AiRequestRejectedException,
    );
    expect(logError).toHaveBeenCalledTimes(1);
    const logged = JSON.stringify(logError.mock.calls);
    expect(logged).toContain('invalid_api_key');
    expect(logged).not.toContain('sk-secret');
  });

  describe('extract', () => {
    const respond = jest.fn();
    const extraction = {
      name: 'price',
      schema: z.object({ maxPrice: z.number().nullable() }),
      instructions: 'Find the price',
      input: 'under $30',
    };
    const buildChat = () => build({ responses: { create: respond } });

    it('returns the answer, and asks OpenAI not to store the text', async () => {
      respond.mockResolvedValue({ output_text: '{"maxPrice":30}' });
      const service = await buildChat();

      await expect(
        service.extract(extraction, { timeoutMs: 3_000, maxRetries: 0 }),
      ).resolves.toEqual({ maxPrice: 30 });
      expect(respond).toHaveBeenCalledWith(
        expect.objectContaining({
          model: 'gpt-6-luna',
          instructions: 'Find the price',
          input: 'under $30',
          store: false,
        }),
        { timeout: 3_000, maxRetries: 0 },
      );
    });

    it.each([
      ['an answer that breaks the schema', '{"maxPrice":"cheap"}'],
      ['an answer cut short', '{"maxPrice":3'],
      ['a refusal, which has no text', ''],
    ])('answers 503 for %s, without logging it', async (_name, output_text) => {
      respond.mockResolvedValue({ output_text, status: 'completed' });
      const service = await buildChat();

      await expect(service.extract(extraction)).rejects.toBeInstanceOf(
        ServiceUnavailableException,
      );
      expect(JSON.stringify(logError.mock.calls)).not.toContain('maxPrice');
    });

    it('is turned off without an API key', async () => {
      const service = await build(null);
      await expect(service.extract(extraction)).rejects.toBeInstanceOf(
        ServiceUnavailableException,
      );
    });
  });
});
