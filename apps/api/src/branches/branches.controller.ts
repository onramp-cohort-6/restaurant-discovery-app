import { Controller, Get, Param, Query } from '@nestjs/common';
import {
  branchSearchQuerySchema,
  type BranchDetailResponse,
  type BranchSearchQuery,
  type BranchSearchResponse,
  reviewListQuerySchema,
  type ReviewListQuery,
  type ReviewListResponse,
} from '@repo/contracts';
import { Public } from '../auth/decorators';
import { ZodValidationPipe } from '../common/pipes';
import { RateLimit } from '../rate-limit';
import { BranchesService } from './branches.service';

// Public browse traffic: every route here shares the browse limit
@RateLimit('browse')
@Controller('branches')
export class BranchesController {
  constructor(private readonly branchesService: BranchesService) {}

  // Browse and filter: open to visitors
  @Public()
  @Get()
  search(
    @Query(new ZodValidationPipe(branchSearchQuerySchema))
    query: BranchSearchQuery,
  ): Promise<BranchSearchResponse> {
    return this.branchesService.search(query);
  }

  // The branch page: open to visitors. IDs are text columns, so any string is
  // safe to look up; one that isn't a branch answers 404.
  @Public()
  @Get(':id')
  findOne(@Param('id') id: string): Promise<BranchDetailResponse> {
    return this.branchesService.findOne(id);
  }

  // The branch page's reviews: open to visitors
  @Public()
  @Get(':id/reviews')
  listReviews(
    @Param('id') id: string,
    @Query(new ZodValidationPipe(reviewListQuerySchema))
    query: ReviewListQuery,
  ): Promise<ReviewListResponse> {
    return this.branchesService.listReviews(id, query);
  }
}
