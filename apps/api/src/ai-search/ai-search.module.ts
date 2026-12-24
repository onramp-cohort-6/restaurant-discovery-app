import { Module } from '@nestjs/common';
import { AiModule } from '../ai/ai.module';
import { BranchesModule } from '../branches/branches.module';
import { CatalogueModule } from '../catalogue/catalogue.module';
import { EmbeddingsModule } from '../embeddings/embeddings.module';
import { RateLimitModule } from '../rate-limit';
import { AiSearchQuotaService } from './ai-search-quota.service';
import { AiSearchController } from './ai-search.controller';
import { AiSearchService } from './ai-search.service';

@Module({
  imports: [
    AiModule,
    BranchesModule,
    CatalogueModule,
    EmbeddingsModule,
    RateLimitModule,
  ],
  controllers: [AiSearchController],
  providers: [AiSearchService, AiSearchQuotaService],
})
export class AiSearchModule {}
