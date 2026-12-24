import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import {
  aiSearchRequestSchema,
  type AiSearchRequest,
  type AiSearchResponse,
} from '@repo/contracts';
import type { User } from '@repo/db';
import { CurrentUser } from '../auth/decorators';
import { ZodValidationPipe } from '../common/pipes';
import { AiSearchService } from './ai-search.service';

// Any signed-in account; visitors have browse and keyword search
@Controller('ai-search')
export class AiSearchController {
  constructor(private readonly aiSearch: AiSearchService) {}

  @Post()
  @HttpCode(HttpStatus.OK)
  search(
    @CurrentUser() user: User,
    @Body(new ZodValidationPipe(aiSearchRequestSchema))
    { query }: AiSearchRequest,
  ): Promise<AiSearchResponse> {
    return this.aiSearch.search(user, query);
  }
}
