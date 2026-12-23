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
  claimDocumentsRequestSchema,
  type ClaimCreateRequest,
  type ClaimDocumentsRequest,
  type ClaimListResponse,
  type ClaimResponse,
} from '@repo/contracts';
import { CurrentUser, Roles } from '../auth/decorators';
import { ZodValidationPipe } from '../common/pipes';
import { ClaimsService } from './claims.service';

const fieldCount = (schema: { shape: object }) =>
  Object.keys(schema.shape).length;
// Well above the longest field: 200 characters of up to 4 bytes each
const MAX_FIELD_BYTES = 2 * 1024;

// The whole body is read into memory before any validation runs, so every part
// of it needs a limit: by default a request may hold 1,000 text fields of 1 MB
const documentsInterceptor = (textFields: number) =>
  FilesInterceptor(CLAIM_DOCUMENTS_FIELD, MAX_CLAIM_DOCUMENTS_PER_REQUEST, {
    // Past a limit multer stops reading, and Nest answers 413 for a file that
    // is too large and 400 for the rest
    limits: {
      fileSize: UPLOAD_LIMITS.claimDocument.maxBytes,
      fields: textFields,
      fieldSize: MAX_FIELD_BYTES,
    },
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
  @UseInterceptors(documentsInterceptor(fieldCount(claimCreateRequestSchema)))
  create(
    @CurrentUser() user: User,
    @Body(new ZodValidationPipe(claimCreateRequestSchema))
    body: ClaimCreateRequest,
    @UploadedFiles() files: Express.Multer.File[] | undefined,
  ): Promise<ClaimResponse> {
    return this.claimsService.create(user.id, body, files ?? []);
  }

  @Post(':id/documents')
  @UseInterceptors(
    documentsInterceptor(fieldCount(claimDocumentsRequestSchema)),
  )
  addDocuments(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(claimDocumentsRequestSchema))
    body: ClaimDocumentsRequest,
    @UploadedFiles() files: Express.Multer.File[] | undefined,
  ): Promise<ClaimResponse> {
    return this.claimsService.addDocuments(user.id, id, body, files ?? []);
  }
}
