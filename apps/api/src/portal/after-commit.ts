import type { Logger } from '@nestjs/common';

// How long a request waits for follow-up work before answering anyway
export const AFTER_COMMIT_TIMEOUT_MS = 5_000;

class AfterCommitTimeoutError extends Error {
  override name = 'TimeoutError';
}

/**
 * Runs follow-up work after a change has committed (queuing an embed job,
 * deleting a replaced file). The change stands either way, so a failure is
 * logged, not thrown. Only the error's name is logged: messages can quote
 * connection details.
 *
 * The wait is capped: if Redis or the bucket stops replying, the request
 * still answers, so the caller doesn't retry a change that was saved. Work
 * that times out may still finish later; a late failure is ignored.
 */
export async function afterCommit(
  logger: Logger,
  what: string,
  work: () => Promise<unknown>,
  timeoutMs = AFTER_COMMIT_TIMEOUT_MS,
): Promise<void> {
  let timer: NodeJS.Timeout | undefined;
  const running = Promise.resolve().then(work);
  running.catch(() => undefined); // A late failure, after the timeout
  try {
    await Promise.race([
      running,
      new Promise((_, reject) => {
        timer = setTimeout(
          () => reject(new AfterCommitTimeoutError()),
          timeoutMs,
        );
      }),
    ]);
  } catch (error) {
    logger.warn(
      `Couldn't ${what} (${error instanceof Error ? error.name : 'unknown error'})`,
    );
  } finally {
    clearTimeout(timer);
  }
}
