import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import type { User } from '@repo/db';
import {
  portalBranchCreateRequestSchema,
  portalBranchUpdateRequestSchema,
  portalPhotoOrderRequestSchema,
  type PortalBranchCreateRequest,
  type PortalBranchListResponse,
  type PortalBranchResponse,
  type PortalBranchUpdateRequest,
  type PortalPhotoOrderRequest,
} from '@repo/contracts';
import {
  CurrentMembership,
  CurrentUser,
  TenantRoles,
} from '../auth/decorators';
import type { TenantMembership } from '../auth/membership.service';
import { ZodValidationPipe } from '../common/pipes';
import { BranchPhotosService } from './branch-photos.service';
import { PortalBranchesService } from './portal-branches.service';
import { requireFile, singleUpload } from './upload.interceptor';

// Branches in the owner portal. Owners reach every branch of their restaurant;
// a manager only their own, and any other answers 404.
@Controller('portal/branches')
export class PortalBranchesController {
  constructor(
    private readonly branches: PortalBranchesService,
    private readonly photos: BranchPhotosService,
  ) {}

  @TenantRoles('OWNER', 'MANAGER')
  @Get()
  list(
    @CurrentMembership() membership: TenantMembership,
  ): Promise<PortalBranchListResponse> {
    return this.branches.list(membership);
  }

  @TenantRoles('OWNER')
  @Post()
  create(
    @CurrentMembership() membership: TenantMembership,
    @Body(new ZodValidationPipe(portalBranchCreateRequestSchema))
    body: PortalBranchCreateRequest,
  ): Promise<PortalBranchResponse> {
    return this.branches.create(membership, body);
  }

  @TenantRoles('OWNER', 'MANAGER')
  @Get(':id')
  get(
    @CurrentMembership() membership: TenantMembership,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<PortalBranchResponse> {
    return this.branches.get(membership, id);
  }

  @TenantRoles('OWNER', 'MANAGER')
  @Patch(':id')
  update(
    @CurrentMembership() membership: TenantMembership,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(portalBranchUpdateRequestSchema))
    body: PortalBranchUpdateRequest,
  ): Promise<PortalBranchResponse> {
    return this.branches.update(membership, id, body);
  }

  @TenantRoles('OWNER')
  @Post(':id/archive')
  archive(
    @CurrentMembership() membership: TenantMembership,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<PortalBranchResponse> {
    return this.branches.archive(membership, id);
  }

  @TenantRoles('OWNER')
  @Post(':id/restore')
  restore(
    @CurrentMembership() membership: TenantMembership,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<PortalBranchResponse> {
    return this.branches.restore(membership, id);
  }

  @TenantRoles('OWNER', 'MANAGER')
  @Post(':id/photos')
  @UseInterceptors(singleUpload('branchPhoto'))
  addPhoto(
    @CurrentMembership() membership: TenantMembership,
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() file: Express.Multer.File | undefined,
  ): Promise<PortalBranchResponse> {
    return this.photos.add(membership, user.id, id, requireFile(file));
  }

  @TenantRoles('OWNER', 'MANAGER')
  @Patch(':id/photos')
  reorderPhotos(
    @CurrentMembership() membership: TenantMembership,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(portalPhotoOrderRequestSchema))
    body: PortalPhotoOrderRequest,
  ): Promise<PortalBranchResponse> {
    return this.photos.reorder(membership, id, body.photoIds);
  }

  @TenantRoles('OWNER', 'MANAGER')
  @Delete(':id/photos/:photoId')
  removePhoto(
    @CurrentMembership() membership: TenantMembership,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('photoId', ParseUUIDPipe) photoId: string,
  ): Promise<PortalBranchResponse> {
    return this.photos.remove(membership, id, photoId);
  }
}
