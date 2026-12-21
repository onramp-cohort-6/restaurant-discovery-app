import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import Redis from 'ioredis';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';
import { AuthGuard } from './guards/auth.guard';
import { RolesGuard } from './guards/roles.guard';
import { TenantRolesGuard } from './guards/tenant-roles.guard';
import { MembershipService } from './membership.service';
import { SessionService } from './session.service';
import { MailModule } from '../mail/mail.module';

@Module({
  imports: [MailModule],
  providers: [
    AuthService,
    SessionService,
    MembershipService,
    {
      provide: 'REDIS_CLIENT',
      useFactory: () => {
        return new Redis(process.env.REDIS_URL);
      },
    },
    // Global guards run in this order: who is calling (user and membership),
    // then their platform role, then their role in the restaurant.
    {
      provide: APP_GUARD,
      useClass: AuthGuard,
    },
    {
      provide: APP_GUARD,
      useClass: RolesGuard,
    },
    {
      provide: APP_GUARD,
      useClass: TenantRolesGuard,
    },
  ],
  controllers: [AuthController],
  exports: [AuthService, SessionService, MembershipService],
})
export class AuthModule {}
