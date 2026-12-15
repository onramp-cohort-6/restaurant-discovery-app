import { Controller, Get, Param, Query } from '@nestjs/common';
import {
  branchReviewListQuerySchema,
  branchSearchQuerySchema,
  idSchema,
  type BranchResponse,
  type BranchReviewListQuery,
  type BranchReviewListResponse,
  type BranchSearchQuery,
  type BranchSearchResponse,
} from '@repo/contracts';
import { Public } from '../auth/decorators';
import { ZodValidationPipe } from '../common/pipes';
import { BranchesService } from './branches.service';

// Browse, the branch page and its reviews: all open to visitors
@Controller('branches')
export class BranchesController {
  constructor(private readonly branchesService: BranchesService) {}

  @Public()
  @Get()
  search(
    @Query(new ZodValidationPipe(branchSearchQuerySchema))
    query: BranchSearchQuery,
  ): Promise<BranchSearchResponse> {
    return this.branchesService.search(query);
  }

  @Public()
  @Get(':id')
  findOne(
    @Param('id', new ZodValidationPipe(idSchema)) id: string,
  ): Promise<BranchResponse> {
    return this.branchesService.findOne(id);
  }

  @Public()
  @Get(':id/reviews')
  listReviews(
    @Param('id', new ZodValidationPipe(idSchema)) id: string,
    @Query(new ZodValidationPipe(branchReviewListQuerySchema))
    query: BranchReviewListQuery,
  ): Promise<BranchReviewListResponse> {
    return this.branchesService.listReviews(id, query);
  }
}
