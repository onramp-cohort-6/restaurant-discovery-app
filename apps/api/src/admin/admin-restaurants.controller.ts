import { Controller, Get, Query } from '@nestjs/common';
import {
  adminRestaurantListQuerySchema,
  type AdminRestaurantListQuery,
  type AdminRestaurantListResponse,
} from '@repo/contracts';
import { Roles } from '../auth/decorators';
import { ZodValidationPipe } from '../common/pipes';
import { AdminRestaurantsService } from './admin-restaurants.service';

@Roles('SUPER_ADMIN')
@Controller('admin/restaurants')
export class AdminRestaurantsController {
  constructor(private readonly restaurants: AdminRestaurantsService) {}

  @Get()
  findAll(
    @Query(new ZodValidationPipe(adminRestaurantListQuerySchema))
    query: AdminRestaurantListQuery,
  ): Promise<AdminRestaurantListResponse> {
    return this.restaurants.findAll(query);
  }
}
