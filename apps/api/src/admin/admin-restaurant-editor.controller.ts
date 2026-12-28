import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import type { User } from '@repo/db';
import {
  portalBranchUpdateRequestSchema,
  portalPhotoOrderRequestSchema,
  portalRestaurantUpdateRequestSchema,
  type AdminRestaurantResponse,
  type PortalAreasResponse,
  type PortalBranchListResponse,
  type PortalBranchResponse,
  type PortalBranchUpdateRequest,
  type PortalPhotoOrderRequest,
  type PortalRestaurantUpdateRequest,
} from '@repo/contracts';
import { CurrentUser, Roles } from '../auth/decorators';
import { ZodValidationPipe } from '../common/pipes';
import { BranchPhotosService } from '../portal/branch-photos.service';
import { adminScope } from '../portal/editor-scope';
import { PortalBranchesService } from '../portal/portal-branches.service';
import { PortalCatalogueService } from '../portal/portal-catalogue.service';
import { PortalService } from '../portal/portal.service';
import { requireFile, singleUpload } from '../portal/upload.interceptor';
import { AdminRestaurantsService } from './admin-restaurants.service';

// Editing any restaurant, claimed or not, with the owner portal's services and
// rules. Adding branches and managing staff stay with the owner. A branch of
// another restaurant than the one in the path answers 404.
@Roles('SUPER_ADMIN')
@Controller('admin')
export class AdminRestaurantEditorController {
  constructor(
    private readonly restaurants: AdminRestaurantsService,
    private readonly portal: PortalService,
    private readonly branches: PortalBranchesService,
    private readonly photos: BranchPhotosService,
    private readonly catalogue: PortalCatalogueService,
  ) {}

  @Get('areas')
  areas(): Promise<PortalAreasResponse> {
    return this.catalogue.areas();
  }

  @Get('restaurants/:id')
  restaurant(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<AdminRestaurantResponse> {
    return this.restaurants.findOne(id);
  }

  @Patch('restaurants/:id')
  async updateRestaurant(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(portalRestaurantUpdateRequestSchema))
    body: PortalRestaurantUpdateRequest,
  ): Promise<AdminRestaurantResponse> {
    await this.portal.updateRestaurant(adminScope(id), body);
    return this.restaurants.findOne(id);
  }

  @Post('restaurants/:id/logo')
  @UseInterceptors(singleUpload('restaurantLogo'))
  async uploadLogo(
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() file: Express.Multer.File | undefined,
  ): Promise<AdminRestaurantResponse> {
    const logo = requireFile(file);
    // 404 before anything is stored: unlike an owner's, this ID may be wrong
    await this.restaurants.findOne(id);
    await this.portal.uploadLogo(adminScope(id), logo);
    return this.restaurants.findOne(id);
  }

  @Delete('restaurants/:id/logo')
  async removeLogo(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<AdminRestaurantResponse> {
    await this.portal.removeLogo(adminScope(id));
    return this.restaurants.findOne(id);
  }

  @Get('restaurants/:id/branches')
  listBranches(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<PortalBranchListResponse> {
    return this.branches.list(adminScope(id));
  }

  @Get('restaurants/:id/branches/:branchId')
  branch(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('branchId', ParseUUIDPipe) branchId: string,
  ): Promise<PortalBranchResponse> {
    return this.branches.get(adminScope(id), branchId);
  }

  @Put('restaurants/:id/branches/:branchId')
  updateBranch(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('branchId', ParseUUIDPipe) branchId: string,
    @Body(new ZodValidationPipe(portalBranchUpdateRequestSchema))
    body: PortalBranchUpdateRequest,
  ): Promise<PortalBranchResponse> {
    return this.branches.update(adminScope(id), branchId, body);
  }

  @Post('restaurants/:id/branches/:branchId/archive')
  archiveBranch(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('branchId', ParseUUIDPipe) branchId: string,
  ): Promise<PortalBranchResponse> {
    return this.branches.archive(adminScope(id), branchId);
  }

  @Post('restaurants/:id/branches/:branchId/restore')
  restoreBranch(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('branchId', ParseUUIDPipe) branchId: string,
  ): Promise<PortalBranchResponse> {
    return this.branches.restore(adminScope(id), branchId);
  }

  @Post('restaurants/:id/branches/:branchId/photos')
  @UseInterceptors(singleUpload('branchPhoto'))
  addPhoto(
    @CurrentUser() admin: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('branchId', ParseUUIDPipe) branchId: string,
    @UploadedFile() file: Express.Multer.File | undefined,
  ): Promise<PortalBranchResponse> {
    return this.photos.add(
      adminScope(id),
      admin.id,
      branchId,
      requireFile(file),
    );
  }

  @Patch('restaurants/:id/branches/:branchId/photos')
  reorderPhotos(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('branchId', ParseUUIDPipe) branchId: string,
    @Body(new ZodValidationPipe(portalPhotoOrderRequestSchema))
    body: PortalPhotoOrderRequest,
  ): Promise<PortalBranchResponse> {
    return this.photos.reorder(adminScope(id), branchId, body.photoIds);
  }

  @Delete('restaurants/:id/branches/:branchId/photos/:photoId')
  removePhoto(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('branchId', ParseUUIDPipe) branchId: string,
    @Param('photoId', ParseUUIDPipe) photoId: string,
  ): Promise<PortalBranchResponse> {
    return this.photos.remove(adminScope(id), branchId, photoId);
  }
}
