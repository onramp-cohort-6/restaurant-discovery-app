import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import type { User } from '@repo/db';
import {
  adminClaimListQuerySchema,
  claimApproveRequestSchema,
  claimDecisionRequestSchema,
  type AdminClaimListQuery,
  type AdminClaimListResponse,
  type AdminClaimResponse,
  type ClaimApproveRequest,
  type ClaimDecisionRequest,
  type ClaimDocumentUrlResponse,
} from '@repo/contracts';
import { CurrentUser, Roles } from '../auth/decorators';
import { ZodValidationPipe } from '../common/pipes';
import { AdminClaimsService } from './admin-claims.service';

@Roles('SUPER_ADMIN')
@Controller('admin/claims')
export class AdminClaimsController {
  constructor(private readonly adminClaimsService: AdminClaimsService) {}

  @Get()
  findAll(
    @Query(new ZodValidationPipe(adminClaimListQuerySchema))
    query: AdminClaimListQuery,
  ): Promise<AdminClaimListResponse> {
    return this.adminClaimsService.findAll(query);
  }

  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string): Promise<AdminClaimResponse> {
    return this.adminClaimsService.findOne(id);
  }

  @Get(':id/documents/:documentId/download-url')
  getDocumentUrl(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('documentId', ParseUUIDPipe) documentId: string,
  ): Promise<ClaimDocumentUrlResponse> {
    return this.adminClaimsService.getDocumentUrl(id, documentId);
  }

  @Post(':id/approve')
  @HttpCode(HttpStatus.OK)
  approve(
    @CurrentUser() admin: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(claimApproveRequestSchema))
    body: ClaimApproveRequest,
  ): Promise<AdminClaimResponse> {
    return this.adminClaimsService.approve(admin.id, id, body);
  }

  @Post(':id/reject')
  @HttpCode(HttpStatus.OK)
  reject(
    @CurrentUser() admin: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(claimDecisionRequestSchema))
    body: ClaimDecisionRequest,
  ): Promise<AdminClaimResponse> {
    return this.adminClaimsService.reject(admin.id, id, body);
  }

  @Post(':id/request-info')
  @HttpCode(HttpStatus.OK)
  requestInfo(
    @CurrentUser() admin: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(claimDecisionRequestSchema))
    body: ClaimDecisionRequest,
  ): Promise<AdminClaimResponse> {
    return this.adminClaimsService.requestInfo(admin.id, id, body);
  }
}
