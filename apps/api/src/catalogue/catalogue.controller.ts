import { Controller, Get } from '@nestjs/common';
import type { CatalogueOptionsResponse } from '@repo/contracts';
import { Public } from '../auth/decorators';
import { RateLimit } from '../rate-limit';
import { CatalogueService } from './catalogue.service';

@RateLimit('browse')
@Controller('catalogue')
export class CatalogueController {
  constructor(private readonly catalogueService: CatalogueService) {}

  // Cuisines, areas by city and tags for the filters: open to visitors
  @Public()
  @Get('options')
  getOptions(): Promise<CatalogueOptionsResponse> {
    return this.catalogueService.getOptions();
  }
}
