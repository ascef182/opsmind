import { BadRequestException, Injectable } from '@nestjs/common';
import type { Prisma, SicafProfile } from '@opsmind/database';
import {
  SICAF_LEVEL_INFO,
  SICAF_LEVELS,
  fromDateKey,
  toDateKey,
  type SicafLevel,
  type SicafLevelInfo,
  type SicafLevelStatus,
  type SicafValidatedLevel,
} from '@opsmind/shared-types';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { AuditService } from '../audit/audit.service';
import type { UpdateSicafLevelDto, UpdateSicafProfileDto } from './dto/sicaf.dto';
import type { OpsGovActor } from './opsgov.types';

export interface SicafLevelView extends SicafLevelInfo {
  status: SicafLevelStatus;
  validUntil: string | null;
  notes: string | null;
}

export type SicafProfileView = Omit<SicafProfile, 'organizationId' | 'updatedAt'> & { updatedAt: string | null };

const EMPTY_PROFILE: SicafProfileView = {
  supplyKind: 'MATERIAL',
  supplyLines: [],
  cep: null,
  contactName: null,
  contactEmail: null,
  contactPhone: null,
  legalRepName: null,
  legalRepCpf: null,
  registrantName: null,
  registrantCpf: null,
  registrantEmail: null,
  bankName: null,
  bankAgency: null,
  bankAccount: null,
  updatedAt: null,
};

@Injectable()
export class SicafService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async listLevels(organizationId: string): Promise<SicafLevelView[]> {
    const rows = await this.prisma.sicafLevel.findMany({ where: { organizationId } });
    const byLevel = new Map(rows.map((r) => [r.level, r]));
    return SICAF_LEVELS.map((level) => {
      const row = byLevel.get(level);
      return {
        ...SICAF_LEVEL_INFO[level],
        status: row?.status ?? 'NAO_INICIADO',
        validUntil: row?.validUntil ? toDateKey(row.validUntil) : null,
        notes: row?.notes ?? null,
      };
    });
  }

  /** Níveis validados, no formato que o cálculo de prontidão da licitação usa. */
  async validatedLevels(organizationId: string): Promise<SicafValidatedLevel[]> {
    const rows = await this.prisma.sicafLevel.findMany({
      where: { organizationId, status: 'VALIDADO', validUntil: { not: null } },
      select: { level: true, validUntil: true },
    });
    return rows.map((r) => ({ level: r.level as SicafLevel, validUntil: toDateKey(r.validUntil as Date) }));
  }

  async updateLevel(organizationId: string, level: number, dto: UpdateSicafLevelDto, actor: OpsGovActor): Promise<SicafLevelView[]> {
    if (!(SICAF_LEVELS as readonly number[]).includes(level)) throw new BadRequestException('Nível do SICAF vai de 1 a 6');
    if (dto.status === 'VALIDADO' && !dto.validUntil) {
      throw new BadRequestException('Informe a validade que o SICAF mostra para o nível validado');
    }
    const data = {
      status: dto.status,
      validUntil: dto.validUntil ? fromDateKey(dto.validUntil) : null,
      notes: dto.notes === undefined ? undefined : dto.notes?.trim() || null,
    };
    await this.prisma.sicafLevel.upsert({
      where: { organizationId_level: { organizationId, level } },
      create: { organizationId, level, ...data },
      update: data,
    });
    await this.audit(organizationId, actor, 'opsgov.sicaf.level_updated', { level, status: dto.status });
    return this.listLevels(organizationId);
  }

  async getProfile(organizationId: string): Promise<SicafProfileView> {
    const row = await this.prisma.sicafProfile.findUnique({ where: { organizationId } });
    return row ? toProfileView(row) : EMPTY_PROFILE;
  }

  async updateProfile(organizationId: string, dto: UpdateSicafProfileDto, actor: OpsGovActor): Promise<SicafProfileView> {
    const { supplyLines, ...rest } = dto;
    const data = {
      ...Object.fromEntries(Object.entries(rest).map(([k, v]) => [k, typeof v === 'string' ? v.trim() || null : v])),
      ...(supplyLines ? { supplyLines: [...new Set(supplyLines.map((l) => l.trim()).filter(Boolean))] } : {}),
    } as Prisma.SicafProfileUncheckedUpdateInput;
    const row = await this.prisma.sicafProfile.upsert({
      where: { organizationId },
      create: { ...(data as Prisma.SicafProfileUncheckedCreateInput), organizationId },
      update: data,
    });
    // Só os nomes dos campos: CPF e conta nunca vão para o log de auditoria.
    await this.audit(organizationId, actor, 'opsgov.sicaf.profile_updated', { changed: Object.keys(dto) });
    return toProfileView(row);
  }

  private audit(organizationId: string, actor: OpsGovActor, action: string, metadata: Record<string, unknown>) {
    return this.auditService.log({
      actorType: actor.type,
      actorId: actor.id,
      organizationId,
      action,
      resource: `Sicaf:${organizationId}`,
      metadata: metadata as Prisma.InputJsonValue,
    });
  }
}

function toProfileView(row: SicafProfile): SicafProfileView {
  return {
    supplyKind: row.supplyKind,
    supplyLines: row.supplyLines,
    cep: row.cep,
    contactName: row.contactName,
    contactEmail: row.contactEmail,
    contactPhone: row.contactPhone,
    legalRepName: row.legalRepName,
    legalRepCpf: row.legalRepCpf,
    registrantName: row.registrantName,
    registrantCpf: row.registrantCpf,
    registrantEmail: row.registrantEmail,
    bankName: row.bankName,
    bankAgency: row.bankAgency,
    bankAccount: row.bankAccount,
    updatedAt: row.updatedAt.toISOString(),
  };
}
