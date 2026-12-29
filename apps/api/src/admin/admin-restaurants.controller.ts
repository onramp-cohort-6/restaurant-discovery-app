import { Controller, Get, Query } from '@nestjs/common';
import type { User } from '@repo/db';
import {
  adminRestaurantListQuerySchema,
  type AdminRestaurantListQuery,
  type AdminRestaurantListResponse,
} from '@repo/contracts';
import { CurrentUser, Roles } from '../auth/decorators';
import { ZodValidationPipe } from '../common/pipes';
import { AdminRestaurantsService } from './admin-restaurants.service';

@Roles('SUPER_ADMIN')
@Controller('admin/restaurants')
export class AdminRestaurantsController {
  constructor(private readonly restaurants: AdminRestaurantsService) {}

  @Get()
  findAll(
    @CurrentUser() admin: User,
    @Query(new ZodValidationPipe(adminRestaurantListQuerySchema))
    query: AdminRestaurantListQuery,
  ): Promise<AdminRestaurantListResponse> {
    return this.restaurants.findAll(admin.id, query);
  }
}
