import { Logger } from '@nestjs/common';
import { afterCommit } from './after-commit';

describe('afterCommit', () => {
  const logger = new Logger('test');
  let warn: jest.SpyInstance;

  beforeEach(() => {
    warn = jest.spyOn(logger, 'warn').mockImplementation();
  });
  afterEach(() => {
    warn.mockRestore();
    jest.useRealTimers();
  });

  it('runs the work', async () => {
    const work = jest.fn().mockResolvedValue('done');
    await afterCommit(logger, 'queue', work);
    expect(work).toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
  });

  it('logs a failure by its name only, without throwing', async () => {
    const error = new Error('redis://user:secret@host');
    error.name = 'ConnectionError';
    await afterCommit(logger, 'queue the branch', () => Promise.reject(error));
    expect(warn).toHaveBeenCalledWith(
      "Couldn't queue the branch (ConnectionError)",
    );
  });

  it('logs work that throws before returning a promise', async () => {
    await afterCommit(logger, 'queue', () => {
      throw new TypeError('boom');
    });
    expect(warn).toHaveBeenCalledWith("Couldn't queue (TypeError)");
  });

  it('stops waiting for work that hangs, and ignores its late failure', async () => {
    jest.useFakeTimers();
    let fail: (error: Error) => void = () => undefined;
    const hanging = new Promise((_, reject) => {
      fail = reject;
    });
    const done = afterCommit(logger, 'queue', () => hanging, 1_000);
    await jest.advanceTimersByTimeAsync(1_000);
    await done;
    expect(warn).toHaveBeenCalledWith("Couldn't queue (TimeoutError)");

    fail(new Error('late'));
    await Promise.resolve();
    expect(warn).toHaveBeenCalledTimes(1);
  });
});
