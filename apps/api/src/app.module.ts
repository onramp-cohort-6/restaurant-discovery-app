import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { ConfigModule } from '@nestjs/config';
import { APP_PIPE } from '@nestjs/core';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AccountModule } from './account/account.module';
import { AuthModule } from './auth/auth.module';
import { MailModule } from './mail/mail.module';
import { ClaimsModule } from './claims/claims.module';
import { DatabaseModule } from './database/database.module';
import { StorageModule } from './storage/storage.module';
import { AiModule } from './ai/ai.module';
import { AiSearchModule } from './ai-search/ai-search.module';
import { EmbeddingsModule } from './embeddings/embeddings.module';
import { CatalogueModule } from './catalogue/catalogue.module';
import { BranchesModule } from './branches/branches.module';
import { ReviewsModule } from './reviews/reviews.module';
import { RestaurantsModule } from './restaurants/restaurants.module';
import { PortalModule } from './portal/portal.module';
import { AdminModule } from './admin/admin.module';
import { RateLimitModule } from './rate-limit';
import { validateEnv } from './config/env';
import { NoNullBytePipe } from './common/pipes';

@Module({
  imports: [
    ConfigModule.forRoot({ validate: validateEnv }),
    BullModule.forRoot({
      connection: {
        url: process.env.REDIS_URL,
      },
    }),
    DatabaseModule,
    // Loaded here so the API checks the bucket at startup; features that store
    // files (claim documents, photos, logos) import StorageModule themselves
    StorageModule,
    AuthModule,
    // After AuthModule: global guards run in import order, and the limits per
    // user need to know who is signed in
    RateLimitModule,
    MailModule,
    AccountModule,
    AiModule,
    EmbeddingsModule,
    AiSearchModule,
    CatalogueModule,
    BranchesModule,
    ReviewsModule,
    RestaurantsModule,
    ClaimsModule,
    PortalModule,
    AdminModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    // Every route param: a null byte answers 400, not a database error
    { provide: APP_PIPE, useClass: NoNullBytePipe },
  ],
})
export class AppModule {}
