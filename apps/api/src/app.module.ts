import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { ConfigModule } from '@nestjs/config';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthModule } from './auth/auth.module';
import { MailModule } from './mail/mail.module';
import { DatabaseModule } from './database/database.module';
import { StorageModule } from './storage/storage.module';
import { AiModule } from './ai/ai.module';
import { CatalogueModule } from './catalogue/catalogue.module';
import { BranchesModule } from './branches/branches.module';
import { RestaurantsModule } from './restaurants/restaurants.module';
import { validateEnv } from './config/env';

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
    MailModule,
    AiModule,
    CatalogueModule,
    BranchesModule,
    RestaurantsModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
