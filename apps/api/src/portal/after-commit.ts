import type { Logger } from '@nestjs/common';

/**
 * Runs follow-up work after a change has committed (queuing an embed job,
 * deleting a replaced file). The change stands either way, so a failure is
 * logged, not thrown. Only the error's name is logged: messages can quote
 * connection details.
 */
export async function afterCommit(
  logger: Logger,
  what: string,
  work: () => Promise<unknown>,
): Promise<void> {
  try {
    await work();
  } catch (error) {
    logger.warn(
      `Couldn't ${what} (${error instanceof Error ? error.name : 'unknown error'})`,
    );
  }
}
