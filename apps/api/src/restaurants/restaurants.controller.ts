import { Controller, Get, Param } from '@nestjs/common';
import type { RestaurantDetailResponse } from '@repo/contracts';
import { Public } from '../auth/decorators';
import { RateLimit } from '../rate-limit';
import { RestaurantsService } from './restaurants.service';

@RateLimit('browse')
@Controller('restaurants')
export class RestaurantsController {
  constructor(private readonly restaurantsService: RestaurantsService) {}

  // The restaurant page: open to visitors. IDs are text columns, so any
  // string is safe to look up; one that isn't a restaurant answers 404.
  @Public()
  @Get(':id')
  findOne(@Param('id') id: string): Promise<RestaurantDetailResponse> {
    return this.restaurantsService.findOne(id);
  }
}
