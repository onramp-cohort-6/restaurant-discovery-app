import { Controller, Get, Query } from '@nestjs/common';
import {
  branchSearchQuerySchema,
  type BranchSearchQuery,
  type BranchSearchResponse,
} from '@repo/contracts';
import { Public } from '../auth/decorators';
import { ZodValidationPipe } from '../common/pipes';
import { BranchesService } from './branches.service';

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
