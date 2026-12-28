import { Logger, ServiceUnavailableException } from '@nestjs/common';
import type Redis from 'ioredis';
import { AiSearchQuotaService } from './ai-search-quota.service';

describe('AiSearchQuotaService', () => {
  const exec = jest.fn();
  const incr = jest.fn().mockReturnThis();
  const expire = jest.fn().mockReturnThis();
  const decr = jest.fn();
  const get = jest.fn();
  const quota = new AiSearchQuotaService({
    multi: () => ({ incr, expire, exec }),
    decr,
    get,
  } as unknown as Redis);
  const counted = (count: number) =>
    exec.mockResolvedValue([
      [null, count],
      [null, 1],
    ]);

  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(Logger.prototype, 'error').mockImplementation();
    jest.spyOn(Logger.prototype, 'warn').mockImplementation();
  });

  it('allows the 30th search of the day and refuses the 31st', async () => {
    counted(30);
    await expect(quota.use('diner')).resolves.toMatchObject({ remaining: 0 });
    expect(decr).not.toHaveBeenCalled();

    counted(31);
    await expect(quota.use('diner')).rejects.toMatchObject({ status: 429 });
    // Refusals don't add up, so a failed search can still be given back
    expect(decr).toHaveBeenCalledTimes(1);
  });

  it('starts a new count at midnight in Beirut', async () => {
    counted(1);
    const before = await quota.use('diner', new Date('2026-12-24T21:59:00Z'));
    const after = await quota.use('diner', new Date('2026-12-24T22:00:00Z'));
    expect(before.key).toBe('ai-search:2026-12-24:diner');
    expect(after.key).toBe('ai-search:2026-12-25:diner');
  });

  it('refuses when Redis cannot count', async () => {
    exec.mockRejectedValue(new Error('down'));
    await expect(quota.use('diner')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });

  it('does not fail when a search cannot be given back', async () => {
    decr.mockRejectedValue(new Error('down'));
    await expect(quota.giveBack('key')).resolves.toBeUndefined();
  });

  it.each([
    [null, 30],
    ['12', 18],
    ['31', 0],
  ])(
    'reads what is left without using a search (%s used)',
    async (used, left) => {
      get.mockResolvedValue(used);
      await expect(quota.remaining('diner')).resolves.toBe(left);
      expect(incr).not.toHaveBeenCalled();
    },
  );
});
