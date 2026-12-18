import { Logger, ServiceUnavailableException } from '@nestjs/common';
import { UnrecoverableError, type Job } from 'bullmq';
import { AiRequestRejectedException } from '../ai/ai-request-rejected.exception';
import type { EmbedBranchJobData } from './embeddings.constants';
import { EmbeddingsProcessor } from './embeddings.processor';
import type { EmbeddingsService } from './embeddings.service';

describe('EmbeddingsProcessor', () => {
  const embedBranch = jest.fn();
  const processor = new EmbeddingsProcessor({
    embedBranch,
  } as unknown as EmbeddingsService);
  const job = {
    name: 'embed-branch',
    data: { branchId: 'branch-1', restaurantId: 'restaurant-1' },
  } as Job<EmbedBranchJobData>;

  beforeEach(() => {
    jest.resetAllMocks();
    jest.spyOn(Logger.prototype, 'warn').mockImplementation();
  });

  it('embeds the branch', async () => {
    await processor.process(job);
    expect(embedBranch).toHaveBeenCalledWith(job.data);
  });

  it('does not retry a request OpenAI refused', async () => {
    embedBranch.mockRejectedValue(new AiRequestRejectedException());
    await expect(processor.process(job)).rejects.toBeInstanceOf(
      UnrecoverableError,
    );
  });

  it('lets a temporary failure be retried', async () => {
    const error = new ServiceUnavailableException();
    embedBranch.mockRejectedValue(error);
    await expect(processor.process(job)).rejects.toBe(error);
  });
});
