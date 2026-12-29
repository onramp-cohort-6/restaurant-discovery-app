import { Module } from '@nestjs/common';
import { EmbeddingsModule } from '../embeddings/embeddings.module';
import { StorageModule } from '../storage/storage.module';
import { BranchPhotosService } from './branch-photos.service';
import { PortalBranchesController } from './portal-branches.controller';
import { PortalBranchesService } from './portal-branches.service';
import { PortalCatalogueService } from './portal-catalogue.service';
import { PortalReviewsController } from './portal-reviews.controller';
import { PortalReviewsService } from './portal-reviews.service';
import { PortalStaffController } from './portal-staff.controller';
import { PortalStaffService } from './portal-staff.service';
import { PortalController } from './portal.controller';
import { PortalService } from './portal.service';

// The owner portal: restaurant settings, branches, staff and the reviews inbox
@Module({
  imports: [StorageModule, EmbeddingsModule],
  controllers: [
    PortalController,
    PortalBranchesController,
    PortalStaffController,
    PortalReviewsController,
  ],
  providers: [
    PortalService,
    PortalCatalogueService,
    PortalBranchesService,
    BranchPhotosService,
    PortalStaffService,
    PortalReviewsService,
  ],
  // The admin panel edits restaurants with the same services (src/admin/)
  exports: [
    PortalService,
    PortalCatalogueService,
    PortalBranchesService,
    BranchPhotosService,
  ],
})
export class PortalModule {}
