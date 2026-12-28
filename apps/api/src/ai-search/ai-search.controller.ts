import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
} from '@nestjs/common';
import {
  aiSearchRequestSchema,
  type AiSearchQuotaResponse,
  type AiSearchRequest,
  type AiSearchResponse,
} from '@repo/contracts';
import type { User } from '@repo/db';
import { CurrentUser } from '../auth/decorators';
import { ZodValidationPipe } from '../common/pipes';
import { RateLimit } from '../rate-limit';
import { AiSearchService } from './ai-search.service';

// Any signed-in account; visitors have browse and keyword search
@Controller('ai-search')
export class AiSearchController {
  constructor(private readonly aiSearch: AiSearchService) {}

  @Get('quota')
  quota(@CurrentUser() user: User): Promise<AiSearchQuotaResponse> {
    return this.aiSearch.quotaFor(user);
  }

  @Post()
  @RateLimit('ai-search')
  @HttpCode(HttpStatus.OK)
  search(
    @CurrentUser() user: User,
    @Body(new ZodValidationPipe(aiSearchRequestSchema))
    body: AiSearchRequest,
  ): Promise<AiSearchResponse> {
    return this.aiSearch.search(user, body);
  }
}
