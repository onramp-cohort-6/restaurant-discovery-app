import { Controller, Get, Param } from '@nestjs/common';
import { idSchema, type RestaurantResponse } from '@repo/contracts';
import { Public } from '../auth/decorators';
import { ZodValidationPipe } from '../common/pipes';
import { RestaurantsService } from './restaurants.service';

@Controller('restaurants')
export class RestaurantsController {
  constructor(private readonly restaurantsService: RestaurantsService) {}

  // The restaurant page: open to visitors
  @Public()
  @Get(':id')
  findOne(
    @Param('id', new ZodValidationPipe(idSchema)) id: string,
  ): Promise<RestaurantResponse> {
    return this.restaurantsService.findOne(id);
  }
}
