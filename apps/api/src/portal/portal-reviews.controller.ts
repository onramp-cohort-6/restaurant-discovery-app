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
  portalReviewListQuerySchema,
  portalReviewReplyRequestSchema,
  portalReviewReplyUpdateRequestSchema,
  portalReviewReplyVersionSchema,
  type PortalReview,
  type PortalReviewListQuery,
  type PortalReviewListResponse,
  type PortalReviewReplyRequest,
  type PortalReviewReplyUpdateRequest,
  type PortalReviewReplyVersion,
} from '@repo/contracts';
import {
  CurrentMembership,
  CurrentUser,
  TenantRoles,
} from '../auth/decorators';
import type { TenantMembership } from '../auth/membership.service';
import { ZodValidationPipe } from '../common/pipes';
import { PortalReviewsService } from './portal-reviews.service';

// The reviews inbox. `:id` is a review; one of another restaurant, or of
// another branch for a manager, answers 404. Admins don't reply.
@TenantRoles('OWNER', 'MANAGER')
@Controller('portal/reviews')
export class PortalReviewsController {
  constructor(private readonly reviews: PortalReviewsService) {}

  @Get()
  list(
    @CurrentMembership() membership: TenantMembership,
    @Query(new ZodValidationPipe(portalReviewListQuerySchema))
    query: PortalReviewListQuery,
  ): Promise<PortalReviewListResponse> {
    return this.reviews.list(membership, query);
  }

  @Post(':id/reply')
  reply(
    @CurrentMembership() membership: TenantMembership,
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(portalReviewReplyRequestSchema))
    body: PortalReviewReplyRequest,
  ): Promise<PortalReview> {
    return this.reviews.reply(membership, userId, id, body);
  }

  @Patch(':id/reply')
  editReply(
    @CurrentMembership() membership: TenantMembership,
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(portalReviewReplyUpdateRequestSchema))
    body: PortalReviewReplyUpdateRequest,
  ): Promise<PortalReview> {
    return this.reviews.editReply(membership, userId, id, body);
  }

  @Delete(':id/reply')
  @HttpCode(HttpStatus.NO_CONTENT)
  removeReply(
    @CurrentMembership() membership: TenantMembership,
    @Param('id', ParseUUIDPipe) id: string,
    @Query(new ZodValidationPipe(portalReviewReplyVersionSchema))
    version: PortalReviewReplyVersion,
  ): Promise<void> {
    return this.reviews.removeReply(membership, id, version);
  }
}
