import { Body, Controller, Get, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { WRITE_ROLES } from '../../shared/constants/roles.constant';
import { CurrentUser } from '../../shared/decorators/current-user.decorator';
import { Roles } from '../../shared/decorators/roles.decorator';
import { RolesGuard } from '../../shared/guards/roles.guard';
import { TenantGuard } from '../../shared/guards/tenant.guard';
import { RecordFulfillmentDto } from './dto/fulfillment.dto';
import { FulfillmentService, type FulfillmentView } from './fulfillment.service';

// Cada etapa é registrada por uma pessoa: a IA não avança a execução.
@UseGuards(TenantGuard, RolesGuard)
@Controller('organizations/:organizationId/opsgov/procurement/:opportunityId/fulfillment')
export class FulfillmentController {
  constructor(private readonly fulfillment: FulfillmentService) {}

  @Get()
  get(
    @Param('organizationId') organizationId: string,
    @Param('opportunityId', ParseUUIDPipe) opportunityId: string,
  ): Promise<FulfillmentView> {
    return this.fulfillment.get(organizationId, opportunityId);
  }

  @Roles(...WRITE_ROLES)
  @Post()
  record(
    @Param('organizationId') organizationId: string,
    @Param('opportunityId', ParseUUIDPipe) opportunityId: string,
    @CurrentUser() user: { id: string },
    @Body() dto: RecordFulfillmentDto,
  ): Promise<FulfillmentView> {
    return this.fulfillment.record(organizationId, opportunityId, dto, { type: 'USER', id: user.id });
  }
}
