import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { ProcurementFulfillmentEvent } from '@opsmind/database';
import {
  fromDateKey,
  fulfillmentAlerts,
  nextFulfillmentStage,
  toDateKey,
  todayInSaoPaulo,
  type FulfillmentAlert,
  type FulfillmentStage,
} from '@opsmind/shared-types';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { AuditService } from '../audit/audit.service';
import type { RecordFulfillmentDto } from './dto/fulfillment.dto';
import type { OpsGovActor } from './opsgov.types';

export interface FulfillmentEventView {
  id: string;
  stage: FulfillmentStage;
  occurredOn: string;
  dueDate: string | null;
  documentNumber: string | null;
  amountCents: number | null;
  notes: string | null;
}

export interface FulfillmentView {
  events: FulfillmentEventView[];
  nextStage: FulfillmentStage | null;
  alerts: FulfillmentAlert[];
}

@Injectable()
export class FulfillmentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async get(organizationId: string, opportunityId: string, today = todayInSaoPaulo()): Promise<FulfillmentView> {
    await this.findWon(organizationId, opportunityId, false);
    const rows = await this.events(organizationId, opportunityId);
    const events = rows.map(toView);
    return { events, nextStage: nextFulfillmentStage(events), alerts: fulfillmentAlerts(events, today) };
  }

  /** Registra a próxima etapa, sempre em ordem: não se pula etapa nem se volta. */
  async record(organizationId: string, opportunityId: string, dto: RecordFulfillmentDto, actor: OpsGovActor): Promise<FulfillmentView> {
    await this.findWon(organizationId, opportunityId, true);
    const events = (await this.events(organizationId, opportunityId)).map(toView);
    const expected = nextFulfillmentStage(events);
    if (expected === null) throw new ConflictException('A execução já terminou: pagamento registrado');
    if (dto.stage !== expected) throw new ConflictException(`A próxima etapa é ${expected}`);
    const previous = events.at(-1);
    if (previous && dto.occurredOn < previous.occurredOn) {
      throw new BadRequestException('A data não pode ser anterior à da etapa anterior');
    }
    if (dto.dueDate && dto.dueDate < dto.occurredOn) throw new BadRequestException('O prazo não pode ser antes da data da etapa');

    const row = await this.prisma.procurementFulfillmentEvent.create({
      data: {
        organizationId,
        opportunityId,
        stage: dto.stage,
        occurredOn: fromDateKey(dto.occurredOn),
        dueDate: dto.dueDate ? fromDateKey(dto.dueDate) : null,
        documentNumber: dto.documentNumber?.trim() || null,
        amountCents: dto.amountCents ?? null,
        notes: dto.notes?.trim() || null,
        actorType: actor.type,
        actorId: actor.id,
      },
    });
    await this.auditService.log({
      actorType: actor.type,
      actorId: actor.id,
      organizationId,
      action: 'opsgov.procurement.fulfillment_recorded',
      resource: `ProcurementOpportunity:${opportunityId}`,
      metadata: { stage: row.stage },
    });
    return this.get(organizationId, opportunityId);
  }

  private events(organizationId: string, opportunityId: string) {
    return this.prisma.procurementFulfillmentEvent.findMany({
      where: { organizationId, opportunityId },
      orderBy: [{ occurredOn: 'asc' }, { createdAt: 'asc' }],
    });
  }

  private async findWon(organizationId: string, opportunityId: string, requireWon: boolean) {
    const row = await this.prisma.procurementOpportunity.findFirst({
      where: { id: opportunityId, organizationId },
      select: { status: true },
    });
    if (!row) throw new NotFoundException('Licitação não encontrada');
    if (requireWon && row.status !== 'GANHA') throw new ConflictException('A execução só começa depois de a licitação ser ganha');
    return row;
  }
}

function toView(row: ProcurementFulfillmentEvent): FulfillmentEventView {
  return {
    id: row.id,
    stage: row.stage,
    occurredOn: toDateKey(row.occurredOn),
    dueDate: row.dueDate ? toDateKey(row.dueDate) : null,
    documentNumber: row.documentNumber,
    amountCents: row.amountCents,
    notes: row.notes,
  };
}
