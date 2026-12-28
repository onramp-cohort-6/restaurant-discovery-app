import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import {
  portalStaffAddRequestSchema,
  portalStaffMoveRequestSchema,
  type PortalStaffAddRequest,
  type PortalStaffMoveRequest,
  type PortalStaffResponse,
} from '@repo/contracts';
import { CurrentMembership, TenantRoles } from '../auth/decorators';
import type { TenantMembership } from '../auth/membership.service';
import { ZodValidationPipe } from '../common/pipes';
import { PortalStaffService } from './portal-staff.service';

// The restaurant's staff, for its owner only. `:id` is a membership; another
// restaurant's answers 404. Every route answers with the staff list.
@TenantRoles('OWNER')
@Controller('portal/staff')
export class PortalStaffController {
  constructor(private readonly staff: PortalStaffService) {}

  @Get()
  list(
    @CurrentMembership() membership: TenantMembership,
  ): Promise<PortalStaffResponse> {
    return this.staff.list(membership);
  }

  @Post()
  add(
    @CurrentMembership() membership: TenantMembership,
    @Body(new ZodValidationPipe(portalStaffAddRequestSchema))
    body: PortalStaffAddRequest,
  ): Promise<PortalStaffResponse> {
    return this.staff.add(membership, body);
  }

  @Patch(':id')
  move(
    @CurrentMembership() membership: TenantMembership,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(portalStaffMoveRequestSchema))
    body: PortalStaffMoveRequest,
  ): Promise<PortalStaffResponse> {
    return this.staff.move(membership, id, body.branchId);
  }

  @Delete(':id')
  remove(
    @CurrentMembership() membership: TenantMembership,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<PortalStaffResponse> {
    return this.staff.remove(membership, id);
  }
}
