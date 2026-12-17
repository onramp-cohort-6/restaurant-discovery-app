import { Logger, ServiceUnavailableException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import OpenAI from 'openai';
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
    expect(create).toHaveBeenCalledWith({
      model: 'text-embedding-3-small',
      input: ['first', 'second'],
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

  it('answers 503 when OpenAI fails, without logging the key', async () => {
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
      ServiceUnavailableException,
    );
    expect(logError).toHaveBeenCalledTimes(1);
    const logged = JSON.stringify(logError.mock.calls);
    expect(logged).toContain('invalid_api_key');
    expect(logged).not.toContain('sk-secret');
  });
});
