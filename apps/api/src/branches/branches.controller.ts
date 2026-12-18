import { Controller, Get, Query } from '@nestjs/common';
import {
  branchSearchQuerySchema,
  type BranchSearchQuery,
  type BranchSearchResponse,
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
}
