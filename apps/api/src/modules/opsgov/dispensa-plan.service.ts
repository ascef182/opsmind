import { Inject, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { PNCP_GATEWAY, type PncpDocument, type PncpGateway } from '@opsmind/integrations';
import { DISPENSA_STANDARD_REQUIREMENTS, type DeliveryMode } from '@opsmind/shared-types';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { AuditService } from '../audit/audit.service';
import type { UpdateDeliveryPlanDto } from './dto/delivery-plan.dto';
import type { OpsGovActor } from './opsgov.types';
import { ProcurementService, type OpportunityDetail } from './procurement.service';

export interface DeliveryPlanView {
  address: string | null;
  deadlineDays: number | null;
  mode: DeliveryMode | null;
  costCents: number | null;
  notes: string | null;
}

// numeroControlePNCP: "46341038000129-1-000821/2026" → cnpj, sequencial, ano.
const CONTROL_NUMBER = /^(\d{14})-\d-(\d{1,9})\/(\d{4})$/;

@Injectable()
export class DispensaPlanService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly procurement: ProcurementService,
    @Inject(PNCP_GATEWAY) private readonly pncp: PncpGateway,
  ) {}

  /** Anexos publicados no PNCP (aviso, termo de referência, minuta). Só links: nada é baixado nem guardado. */
  async documents(organizationId: string, opportunityId: string): Promise<PncpDocument[]> {
    const row = await this.prisma.procurementOpportunity.findFirst({
      where: { id: opportunityId, organizationId },
      select: { source: true, sourceRef: true },
    });
    if (!row) throw new NotFoundException('Licitação não encontrada');
    const match = row.source === 'PNCP' && row.sourceRef ? CONTROL_NUMBER.exec(row.sourceRef) : null;
    if (!match) return [];
    try {
      return await this.pncp.listDocuments(match[1]!, Number(match[3]), Number(match[2]));
    } catch {
      throw new ServiceUnavailableException('O PNCP não respondeu agora. Tente de novo em instantes.');
    }
  }

  async updateDeliveryPlan(
    organizationId: string,
    opportunityId: string,
    dto: UpdateDeliveryPlanDto,
    actor: OpsGovActor,
  ): Promise<OpportunityDetail> {
    const exists = await this.prisma.procurementOpportunity.findFirst({ where: { id: opportunityId, organizationId }, select: { id: true } });
    if (!exists) throw new NotFoundException('Licitação não encontrada');
    await this.prisma.procurementOpportunity.update({
      where: { id: opportunityId },
      data: {
        deliveryAddress: dto.address === undefined ? undefined : dto.address?.trim() || null,
        deliveryDeadlineDays: dto.deadlineDays,
        deliveryMode: dto.mode,
        deliveryCostCents: dto.costCents,
        deliveryNotes: dto.notes === undefined ? undefined : dto.notes?.trim() || null,
      },
    });
    await this.auditService.log({
      actorType: actor.type,
      actorId: actor.id,
      organizationId,
      action: 'opsgov.procurement.delivery_plan_updated',
      resource: `ProcurementOpportunity:${opportunityId}`,
      metadata: { changed: Object.keys(dto) },
    });
    return this.procurement.getOpportunity(organizationId, opportunityId);
  }

  /** Cria o checklist padrão de dispensa, pulando o que já está na lista (mesma descrição). */
  async applyStandardChecklist(organizationId: string, opportunityId: string, actor: OpsGovActor): Promise<OpportunityDetail> {
    const current = await this.procurement.getOpportunity(organizationId, opportunityId);
    const existing = new Set(current.requirements.map((r) => r.description.trim().toLowerCase()));
    for (const req of DISPENSA_STANDARD_REQUIREMENTS) {
      if (existing.has(req.description.toLowerCase())) continue;
      await this.procurement.addRequirement(
        organizationId,
        opportunityId,
        { type: req.type, description: req.description, certificateType: req.certificateType },
        actor,
      );
    }
    return this.procurement.getOpportunity(organizationId, opportunityId);
  }
}
