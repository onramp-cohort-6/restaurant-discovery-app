import {
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { EmbeddingsRebuildResponse } from '@repo/contracts';
import { Roles } from '../auth/decorators';
import { AiService } from '../ai/ai.service';
import { EmbeddingsService } from './embeddings.service';

@Roles('SUPER_ADMIN')
@Controller('admin/embeddings')
export class EmbeddingsController {
  constructor(
    private readonly embeddings: EmbeddingsService,
    private readonly ai: AiService,
  ) {}

  // Fills in or refreshes every branch's vector, e.g. after an import or a
  // change to buildBranchDocument(). Branches that didn't change cost nothing.
  @Post('branches')
  @HttpCode(HttpStatus.ACCEPTED)
  async rebuildBranches(): Promise<EmbeddingsRebuildResponse> {
    if (!this.ai.isEnabled) {
      throw new ServiceUnavailableException('AI features are turned off.');
    }
    return { queued: await this.embeddings.queueAllBranches() };
  }
}
