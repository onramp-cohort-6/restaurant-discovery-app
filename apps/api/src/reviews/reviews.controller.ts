import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  myReviewListQuerySchema,
  reviewCreateRequestSchema,
  reviewUpdateRequestSchema,
  type MyReview,
  type MyReviewListQuery,
  type MyReviewListResponse,
  type ReviewCreateRequest,
  type ReviewEligibilityResponse,
  type ReviewUpdateRequest,
} from '@repo/contracts';
import { CurrentUser, Roles } from '../auth/decorators';
import { ZodValidationPipe } from '../common/pipes';
import { ReviewsService } from './reviews.service';

// A diner's own reviews. Admins don't write reviews; the public list,
// GET /branches/:id/reviews, is in BranchesController.
@Roles('MEMBER')
@Controller()
export class ReviewsController {
  constructor(private readonly reviewsService: ReviewsService) {}

  @Post('branches/:branchId/reviews')
  create(
    @CurrentUser('id') userId: string,
    @Param('branchId', ParseUUIDPipe) branchId: string,
    @Body(new ZodValidationPipe(reviewCreateRequestSchema))
    body: ReviewCreateRequest,
  ): Promise<MyReview> {
    return this.reviewsService.create(userId, branchId, body);
  }

  @Get('branches/:branchId/review-eligibility')
  checkEligibility(
    @CurrentUser('id') userId: string,
    @Param('branchId', ParseUUIDPipe) branchId: string,
  ): Promise<ReviewEligibilityResponse> {
    return this.reviewsService.checkEligibility(userId, branchId);
  }

  @Get('reviews/mine')
  findMine(
    @CurrentUser('id') userId: string,
    @Query(new ZodValidationPipe(myReviewListQuerySchema))
    query: MyReviewListQuery,
  ): Promise<MyReviewListResponse> {
    return this.reviewsService.findMine(userId, query);
  }

  @Patch('reviews/:id')
  update(
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(reviewUpdateRequestSchema))
    body: ReviewUpdateRequest,
  ): Promise<MyReview> {
    return this.reviewsService.update(userId, id, body);
  }

  @Delete('reviews/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.reviewsService.remove(userId, id);
  }
}
