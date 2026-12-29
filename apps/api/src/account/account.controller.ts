import { Body, Controller, Put } from '@nestjs/common';
import {
  accountCuisinesUpdateRequestSchema,
  type AccountCuisinesResponse,
  type AccountCuisinesUpdateRequest,
} from '@repo/contracts';
import { CurrentUser } from '../auth/decorators';
import { ZodValidationPipe } from '../common/pipes';
import { AccountService } from './account.service';

// The signed-in user's own account, whatever their role
@Controller('account')
export class AccountController {
  constructor(private readonly accountService: AccountService) {}

  @Put('cuisines')
  updateCuisines(
    @CurrentUser('id') userId: string,
    @Body(new ZodValidationPipe(accountCuisinesUpdateRequestSchema))
    body: AccountCuisinesUpdateRequest,
  ): Promise<AccountCuisinesResponse> {
    return this.accountService.updateCuisines(userId, body.cuisineSlugs);
  }
}
