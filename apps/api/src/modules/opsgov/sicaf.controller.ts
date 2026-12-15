import { Body, Controller, Get, Param, ParseIntPipe, Put, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../../shared/decorators/current-user.decorator';
import { Roles } from '../../shared/decorators/roles.decorator';
import { RolesGuard } from '../../shared/guards/roles.guard';
import { TenantGuard } from '../../shared/guards/tenant.guard';
import { FINANCE_READ_ROLE, FINANCE_WRITE_ROLE } from '../finance/finance.constants';
import { UpdateSicafLevelDto, UpdateSicafProfileDto } from './dto/sicaf.dto';
import { SicafService, type SicafLevelView, type SicafProfileView } from './sicaf.service';

// Níveis: qualquer membro lê (não há dado pessoal). Ficha com CPF e conta
// bancária: leitura MANAGER+, e toda escrita do SICAF é ADMIN+.
@UseGuards(TenantGuard, RolesGuard)
@Controller('organizations/:organizationId/opsgov/sicaf')
export class SicafController {
  constructor(private readonly sicaf: SicafService) {}

  @Get('levels')
  listLevels(@Param('organizationId') organizationId: string): Promise<SicafLevelView[]> {
    return this.sicaf.listLevels(organizationId);
  }

  @Roles(FINANCE_WRITE_ROLE)
  @Put('levels/:level')
  updateLevel(
    @Param('organizationId') organizationId: string,
    @Param('level', ParseIntPipe) level: number,
    @CurrentUser() user: { id: string },
    @Body() dto: UpdateSicafLevelDto,
  ): Promise<SicafLevelView[]> {
    return this.sicaf.updateLevel(organizationId, level, dto, { type: 'USER', id: user.id });
  }

  @Roles(FINANCE_READ_ROLE)
  @Get('profile')
  getProfile(@Param('organizationId') organizationId: string): Promise<SicafProfileView> {
    return this.sicaf.getProfile(organizationId);
  }

  @Roles(FINANCE_WRITE_ROLE)
  @Put('profile')
  updateProfile(
    @Param('organizationId') organizationId: string,
    @CurrentUser() user: { id: string },
    @Body() dto: UpdateSicafProfileDto,
  ): Promise<SicafProfileView> {
    return this.sicaf.updateProfile(organizationId, dto, { type: 'USER', id: user.id });
  }
}
