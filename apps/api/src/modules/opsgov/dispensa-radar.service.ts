import { BadRequestException, Injectable } from '@nestjs/common';
import type { DispensaRadarSettings, Prisma } from '@opsmind/database';
import { DEFAULT_DISPENSA_KEYWORDS, evaluateDispensaMargin, type DispensaMarginResult } from '@opsmind/shared-types';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { AuditService } from '../audit/audit.service';
import type { DispensaQuoteDto, UpdateDispensaRadarSettingsDto } from './dto/dispensa-radar.dto';
import type { OpsGovActor } from './opsgov.types';

// O governo costuma pagar em até 30 dias do ateste (Lei 14.133, art. 141): ponto de partida da conta de caixa.
const DEFAULT_GOVERNMENT_PAYMENT_DAYS = 30;

export interface DispensaRadarSettingsView {
  enabled: boolean;
  ufs: string[];
  keywords: string[];
  usingDefaultKeywords: boolean;
  minValueCents: number;
  maxValueCents: number;
  minMarginBps: number;
  cashCents: number;
  creditCents: number;
  lastScanAt: string | null;
}

@Injectable()
export class DispensaRadarService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async getSettings(organizationId: string): Promise<DispensaRadarSettingsView> {
    const row = await this.prisma.dispensaRadarSettings.findUnique({ where: { organizationId } });
    return toView(row);
  }

  async updateSettings(
    organizationId: string,
    dto: UpdateDispensaRadarSettingsDto,
    actor: OpsGovActor,
  ): Promise<DispensaRadarSettingsView> {
    const current = toView(await this.prisma.dispensaRadarSettings.findUnique({ where: { organizationId } }));
    const min = dto.minValueCents ?? current.minValueCents;
    const max = dto.maxValueCents ?? current.maxValueCents;
    if (max < min) throw new BadRequestException('Valor máximo menor que o mínimo');
    const enabled = dto.enabled ?? current.enabled;
    const ufs = dto.ufs ? [...new Set(dto.ufs)] : undefined;
    if (enabled && (ufs ?? current.ufs).length === 0) throw new BadRequestException('Escolha ao menos uma UF para ligar o radar');

    const data = {
      enabled,
      ufs,
      keywords: dto.keywords ? [...new Set(dto.keywords.map((k) => k.trim().toLowerCase()).filter(Boolean))] : undefined,
      minValueCents: dto.minValueCents,
      maxValueCents: dto.maxValueCents,
      minMarginBps: dto.minMarginBps,
      cashCents: dto.cashCents,
      creditCents: dto.creditCents,
    };
    const row = await this.prisma.dispensaRadarSettings.upsert({
      where: { organizationId },
      create: { organizationId, ...data, ufs: data.ufs ?? [], keywords: data.keywords ?? [] },
      update: data,
    });
    await this.auditService.log({
      actorType: actor.type,
      actorId: actor.id,
      organizationId,
      action: 'opsgov.dispensa_radar.settings_updated',
      resource: `DispensaRadarSettings:${organizationId}`,
      metadata: { changed: Object.keys(dto) } as Prisma.InputJsonValue,
    });
    return toView(row);
  }

  async evaluate(organizationId: string, quote: DispensaQuoteDto): Promise<DispensaMarginResult> {
    const settings = await this.getSettings(organizationId);
    try {
      return evaluateDispensaMargin({
        quantity: quote.quantity,
        bidUnitPriceCents: quote.bidUnitPriceCents,
        supplierUnitCostCents: quote.supplierUnitCostCents,
        freightCents: quote.freightCents,
        otherCostsCents: quote.otherCostsCents ?? 0,
        cardFeeBps: quote.cardFeeBps ?? 0,
        supplierPaymentTermDays: quote.supplierPaymentTermDays,
        expectedGovernmentPaymentDays: quote.expectedGovernmentPaymentDays ?? DEFAULT_GOVERNMENT_PAYMENT_DAYS,
        policy: settings,
      });
    } catch (error) {
      throw new BadRequestException(error instanceof Error ? error.message : 'Cotação inválida');
    }
  }
}

function toView(row: DispensaRadarSettings | null): DispensaRadarSettingsView {
  const keywords = row?.keywords ?? [];
  return {
    enabled: row?.enabled ?? false,
    ufs: row?.ufs ?? [],
    keywords: keywords.length > 0 ? keywords : [...DEFAULT_DISPENSA_KEYWORDS],
    usingDefaultKeywords: keywords.length === 0,
    minValueCents: row?.minValueCents ?? 50_000,
    maxValueCents: row?.maxValueCents ?? 500_000,
    minMarginBps: row?.minMarginBps ?? 1_500,
    cashCents: row?.cashCents ?? 0,
    creditCents: row?.creditCents ?? 0,
    lastScanAt: row?.lastScanAt?.toISOString() ?? null,
  };
}
