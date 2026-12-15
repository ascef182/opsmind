import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Put, UseGuards } from '@nestjs/common';
import type { PncpDocument } from '@opsmind/integrations';
import { WRITE_ROLES } from '../../shared/constants/roles.constant';
import { CurrentUser } from '../../shared/decorators/current-user.decorator';
import { Roles } from '../../shared/decorators/roles.decorator';
import { RolesGuard } from '../../shared/guards/roles.guard';
import { TenantGuard } from '../../shared/guards/tenant.guard';
import { UpdateDeliveryPlanDto } from './dto/delivery-plan.dto';
import { TransactionTimeout } from '../../shared/decorators/transaction-timeout.decorator';
import { EditalReaderService, type EditalReading, type EditalTriageResult } from './edital-reader.service';
import { DispensaPlanService } from './dispensa-plan.service';
import type { OpportunityDetail } from './procurement.service';

@UseGuards(TenantGuard, RolesGuard)
@Controller('organizations/:organizationId/opsgov/procurement/:opportunityId')
export class DispensaPlanController {
  constructor(
    private readonly plan: DispensaPlanService,
    private readonly edital: EditalReaderService,
  ) {}

  @Get('documents')
  documents(
    @Param('organizationId') organizationId: string,
    @Param('opportunityId', ParseUUIDPipe) opportunityId: string,
  ): Promise<PncpDocument[]> {
    return this.plan.documents(organizationId, opportunityId);
  }

  @Roles(...WRITE_ROLES)
  @Put('delivery-plan')
  updateDeliveryPlan(
    @Param('organizationId') organizationId: string,
    @Param('opportunityId', ParseUUIDPipe) opportunityId: string,
    @CurrentUser() user: { id: string },
    @Body() dto: UpdateDeliveryPlanDto,
  ): Promise<OpportunityDetail> {
    return this.plan.updateDeliveryPlan(organizationId, opportunityId, dto, { type: 'USER', id: user.id });
  }

  @Roles(...WRITE_ROLES)
  @Post('standard-checklist')
  standardChecklist(
    @Param('organizationId') organizationId: string,
    @Param('opportunityId', ParseUUIDPipe) opportunityId: string,
    @CurrentUser() user: { id: string },
  ): Promise<OpportunityDetail> {
    return this.plan.applyStandardChecklist(organizationId, opportunityId, { type: 'USER', id: user.id });
  }

  // Baixa os PDFs do PNCP e chama a IA: passa de 10s. Só sugere; quem aplica é uma pessoa.
  @Roles(...WRITE_ROLES)
  @TransactionTimeout(120_000)
  @Post('read-edital')
  readEdital(
    @Param('organizationId') organizationId: string,
    @Param('opportunityId', ParseUUIDPipe) opportunityId: string,
    @CurrentUser() user: { id: string },
  ): Promise<EditalReading> {
    return this.edital.read(organizationId, opportunityId, user.id);
  }

  // Triagem por regras: só baixa e lê os PDFs, sem IA e sem custo.
  @Roles(...WRITE_ROLES)
  @TransactionTimeout(120_000)
  @Post('triage-edital')
  triageEdital(
    @Param('organizationId') organizationId: string,
    @Param('opportunityId', ParseUUIDPipe) opportunityId: string,
  ): Promise<EditalTriageResult> {
    return this.edital.triage(organizationId, opportunityId);
  }
}
