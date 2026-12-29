import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import type { User } from '@repo/db';
import {
  adminUserListQuerySchema,
  adminUserRoleRequestSchema,
  type AdminUserListQuery,
  type AdminUserListResponse,
  type AdminUserResponse,
  type AdminUserRoleRequest,
} from '@repo/contracts';
import { CurrentUser, Roles } from '../auth/decorators';
import { ZodValidationPipe } from '../common/pipes';
import { AdminUsersService } from './admin-users.service';

@Roles('SUPER_ADMIN')
@Controller('admin/users')
export class AdminUsersController {
  constructor(private readonly users: AdminUsersService) {}

  @Get()
  findAll(
    @CurrentUser() admin: User,
    @Query(new ZodValidationPipe(adminUserListQuerySchema))
    query: AdminUserListQuery,
  ): Promise<AdminUserListResponse> {
    return this.users.findAll(admin.id, query);
  }

  @Post(':id/suspend')
  @HttpCode(HttpStatus.OK)
  suspend(
    @CurrentUser() admin: User,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<AdminUserResponse> {
    return this.users.suspend(admin.id, id);
  }

  @Post(':id/reinstate')
  @HttpCode(HttpStatus.OK)
  reinstate(
    @CurrentUser() admin: User,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<AdminUserResponse> {
    return this.users.reinstate(admin.id, id);
  }

  @Put(':id/role')
  setRole(
    @CurrentUser() admin: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(adminUserRoleRequestSchema))
    body: AdminUserRoleRequest,
  ): Promise<AdminUserResponse> {
    return this.users.setRole(admin.id, id, body.role);
  }
}
