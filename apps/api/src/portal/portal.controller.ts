import {
  Body,
  Controller,
  Delete,
  Get,
  Patch,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import {
  portalRestaurantUpdateRequestSchema,
  type PortalAreasResponse,
  type PortalContextResponse,
  type PortalRestaurantResponse,
  type PortalRestaurantUpdateRequest,
} from '@repo/contracts';
import { CurrentMembership, TenantRoles } from '../auth/decorators';
import type { TenantMembership } from '../auth/membership.service';
import { ZodValidationPipe } from '../common/pipes';
import { PortalCatalogueService } from './portal-catalogue.service';
import { PortalService } from './portal.service';
import { requireFile, singleUpload } from './upload.interceptor';

// The owner portal's shell and restaurant settings. Diners and admins have no
// membership, so they get a 403.
@Controller('portal')
export class PortalController {
  constructor(
    private readonly portal: PortalService,
    private readonly catalogue: PortalCatalogueService,
  ) {}

  @TenantRoles('OWNER', 'MANAGER')
  @Get()
  context(
    @CurrentMembership() membership: TenantMembership,
  ): Promise<PortalContextResponse> {
    return this.portal.getContext(membership);
  }

  @TenantRoles('OWNER', 'MANAGER')
  @Get('areas')
  areas(): Promise<PortalAreasResponse> {
    return this.catalogue.areas();
  }

  @TenantRoles('OWNER')
  @Get('restaurant')
  restaurant(
    @CurrentMembership() membership: TenantMembership,
  ): Promise<PortalRestaurantResponse> {
    return this.portal.getRestaurant(membership);
  }

  @TenantRoles('OWNER')
  @Patch('restaurant')
  updateRestaurant(
    @CurrentMembership() membership: TenantMembership,
    @Body(new ZodValidationPipe(portalRestaurantUpdateRequestSchema))
    body: PortalRestaurantUpdateRequest,
  ): Promise<PortalRestaurantResponse> {
    return this.portal.updateRestaurant(membership, body);
  }

  @TenantRoles('OWNER')
  @Post('restaurant/logo')
  @UseInterceptors(singleUpload('restaurantLogo'))
  uploadLogo(
    @CurrentMembership() membership: TenantMembership,
    @UploadedFile() file: Express.Multer.File | undefined,
  ): Promise<PortalRestaurantResponse> {
    return this.portal.uploadLogo(membership, requireFile(file));
  }

  @TenantRoles('OWNER')
  @Delete('restaurant/logo')
  removeLogo(
    @CurrentMembership() membership: TenantMembership,
  ): Promise<PortalRestaurantResponse> {
    return this.portal.removeLogo(membership);
  }
}
