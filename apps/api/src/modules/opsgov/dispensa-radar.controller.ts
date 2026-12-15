import { Body, Controller, Get, HttpCode, Param, Post, Put, UseGuards } from '@nestjs/common';
import type { DispensaMarginResult } from '@opsmind/shared-types';
import { CurrentUser } from '../../shared/decorators/current-user.decorator';
import { Roles } from '../../shared/decorators/roles.decorator';
import { RolesGuard } from '../../shared/guards/roles.guard';
import { TenantGuard } from '../../shared/guards/tenant.guard';
import { FINANCE_READ_ROLE, FINANCE_WRITE_ROLE } from '../finance/finance.constants';
import { DispensaRadarService, type DispensaRadarSettingsView } from './dispensa-radar.service';
import { DispensaQuoteDto, UpdateDispensaRadarSettingsDto } from './dto/dispensa-radar.dto';

// Caixa, crédito e margem são dado financeiro: leitura MANAGER+, escrita ADMIN+.
@UseGuards(TenantGuard, RolesGuard)
@Controller('organizations/:organizationId/opsgov/dispensa-radar')
export class DispensaRadarController {
  constructor(private readonly radar: DispensaRadarService) {}

  @Roles(FINANCE_READ_ROLE)
  @Get('settings')
  getSettings(@Param('organizationId') organizationId: string): Promise<DispensaRadarSettingsView> {
    return this.radar.getSettings(organizationId);
  }

  @Roles(FINANCE_WRITE_ROLE)
  @Put('settings')
  updateSettings(
    @Param('organizationId') organizationId: string,
    @CurrentUser() user: { id: string },
    @Body() dto: UpdateDispensaRadarSettingsDto,
  ): Promise<DispensaRadarSettingsView> {
    return this.radar.updateSettings(organizationId, dto, { type: 'USER', id: user.id });
  }

  @Roles(FINANCE_READ_ROLE)
  @Post('evaluate')
  @HttpCode(200)
  evaluate(@Param('organizationId') organizationId: string, @Body() dto: DispensaQuoteDto): Promise<DispensaMarginResult> {
    return this.radar.evaluate(organizationId, dto);
  }
}
