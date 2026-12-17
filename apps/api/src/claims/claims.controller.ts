import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import type { User } from '@repo/db';
import {
  CLAIM_DOCUMENTS_FIELD,
  MAX_CLAIM_DOCUMENTS_PER_REQUEST,
  UPLOAD_LIMITS,
  claimCreateRequestSchema,
  type ClaimCreateRequest,
  type ClaimListResponse,
  type ClaimResponse,
} from '@repo/contracts';
import { CurrentUser, Roles } from '../auth/decorators';
import { ZodValidationPipe } from '../common/pipes';
import { ClaimsService } from './claims.service';

const documentsInterceptor = () =>
  FilesInterceptor(CLAIM_DOCUMENTS_FIELD, MAX_CLAIM_DOCUMENTS_PER_REQUEST, {
    // Past the limit multer stops reading, and Nest answers 413
    limits: { fileSize: UPLOAD_LIMITS.claimDocument.maxBytes },
    // Browsers send UTF-8 filenames, which multer reads as Latin-1 by default
    defParamCharset: 'utf8',
  });

// Admins decide on claims, so they can't send one
@Roles('MEMBER')
@Controller('claims')
export class ClaimsController {
  constructor(private readonly claimsService: ClaimsService) {}

  @Get('mine')
  findMine(@CurrentUser() user: User): Promise<ClaimListResponse> {
    return this.claimsService.findMine(user.id);
  }

  @Post()
  @UseInterceptors(documentsInterceptor())
  create(
    @CurrentUser() user: User,
    @Body(new ZodValidationPipe(claimCreateRequestSchema))
    body: ClaimCreateRequest,
    @UploadedFiles() files: Express.Multer.File[] | undefined,
  ): Promise<ClaimResponse> {
    return this.claimsService.create(user.id, body, files ?? []);
  }

  @Post(':id/documents')
  @UseInterceptors(documentsInterceptor())
  addDocuments(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFiles() files: Express.Multer.File[] | undefined,
  ): Promise<ClaimResponse> {
    return this.claimsService.addDocuments(user.id, id, files ?? []);
  }
}
