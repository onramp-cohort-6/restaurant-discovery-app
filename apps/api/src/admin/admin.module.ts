import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { AdminRestaurantsController } from './admin-restaurants.controller';
import { AdminRestaurantsService } from './admin-restaurants.service';
import { AdminUsersController } from './admin-users.controller';
import { AdminUsersService } from './admin-users.service';

// The admin panel's restaurants and users. The claims queue is in src/claims/.
@Module({
  imports: [AuthModule],
  controllers: [AdminRestaurantsController, AdminUsersController],
  providers: [AdminRestaurantsService, AdminUsersService],
})
export class AdminModule {}
