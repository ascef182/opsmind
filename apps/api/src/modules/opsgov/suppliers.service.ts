import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma, Supplier, SupplierQuote } from '@opsmind/database';
import { fromDateKey, toDateKey, type DispensaMarginResult } from '@opsmind/shared-types';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { DispensaRadarService } from './dispensa-radar.service';
import type { CreateSupplierDto, CreateSupplierQuoteDto, UpdateSupplierDto } from './dto/supplier.dto';
import type { OpsGovActor } from './opsgov.types';

export interface SupplierView {
  id: string;
  name: string;
  cnpj: string | null;
  email: string | null;
  phone: string | null;
  website: string | null;
  paymentTermDays: number;
  notes: string | null;
}

export interface SupplierQuoteView {
  id: string;
  supplier: { id: string; name: string };
  unitCostCents: number;
  freightCents: number;
  // Entrega ao órgão (plano de entrega da licitação), já somada ao frete na conta de margem.
  deliveryCostCents: number | null;
  paymentTermDays: number;
  validUntil: string | null;
  url: string | null;
  notes: string | null;
  createdAt: string;
  /** Conta com o lance no valor estimado pelo órgão; null se o item não tem estimativa. */
  evaluation: DispensaMarginResult | null;
}

const isUniqueViolation = (error: unknown) =>
  typeof error === 'object' && error !== null && (error as { code?: unknown }).code === 'P2002';

@Injectable()
export class SuppliersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly radar: DispensaRadarService,
  ) {}

  async list(organizationId: string): Promise<SupplierView[]> {
    const rows = await this.prisma.supplier.findMany({ where: { organizationId }, orderBy: { name: 'asc' } });
    return rows.map(toSupplierView);
  }

  async create(organizationId: string, dto: CreateSupplierDto, actor: OpsGovActor): Promise<SupplierView> {
    try {
      const row = await this.prisma.supplier.create({ data: { organizationId, ...clean(dto), name: dto.name.trim() } });
      await this.audit(organizationId, actor, 'opsgov.supplier.created', `Supplier:${row.id}`);
      return toSupplierView(row);
    } catch (error) {
      if (isUniqueViolation(error)) throw new ConflictException('Já existe um fornecedor com esse nome');
      throw error;
    }
  }

  async update(organizationId: string, id: string, dto: UpdateSupplierDto, actor: OpsGovActor): Promise<SupplierView> {
    await this.findSupplier(organizationId, id);
    try {
      const row = await this.prisma.supplier.update({ where: { id }, data: { ...clean(dto), name: dto.name?.trim() } });
      await this.audit(organizationId, actor, 'opsgov.supplier.updated', `Supplier:${id}`);
      return toSupplierView(row);
    } catch (error) {
      if (isUniqueViolation(error)) throw new ConflictException('Já existe um fornecedor com esse nome');
      throw error;
    }
  }

  async listQuotes(organizationId: string, opportunityId: string, itemId: string): Promise<SupplierQuoteView[]> {
    const item = await this.findItem(organizationId, opportunityId, itemId);
    const rows = await this.prisma.supplierQuote.findMany({
      where: { organizationId, itemId },
      include: { supplier: { select: { id: true, name: true } } },
      orderBy: { unitCostCents: 'asc' },
    });
    return Promise.all(rows.map((q) => this.toQuoteView(organizationId, item, q)));
  }

  async createQuote(
    organizationId: string,
    opportunityId: string,
    itemId: string,
    dto: CreateSupplierQuoteDto,
    actor: OpsGovActor,
  ): Promise<SupplierQuoteView> {
    const item = await this.findItem(organizationId, opportunityId, itemId);
    await this.findSupplier(organizationId, dto.supplierId);
    const row = await this.prisma.supplierQuote.create({
      data: {
        organizationId,
        itemId,
        supplierId: dto.supplierId,
        unitCostCents: dto.unitCostCents,
        freightCents: dto.freightCents ?? 0,
        paymentTermDays: dto.paymentTermDays,
        validUntil: dto.validUntil ? fromDateKey(dto.validUntil) : null,
        url: dto.url?.trim() || null,
        notes: dto.notes?.trim() || null,
      },
      include: { supplier: { select: { id: true, name: true } } },
    });
    await this.audit(organizationId, actor, 'opsgov.supplier_quote.created', `SupplierQuote:${row.id}`);
    return this.toQuoteView(organizationId, item, row);
  }

  async removeQuote(organizationId: string, opportunityId: string, itemId: string, quoteId: string, actor: OpsGovActor): Promise<void> {
    await this.findItem(organizationId, opportunityId, itemId);
    const { count } = await this.prisma.supplierQuote.deleteMany({ where: { id: quoteId, itemId, organizationId } });
    if (count === 0) throw new NotFoundException('Cotação não encontrada');
    await this.audit(organizationId, actor, 'opsgov.supplier_quote.deleted', `SupplierQuote:${quoteId}`);
  }

  private async toQuoteView(
    organizationId: string,
    item: { quantity: Prisma.Decimal; estimatedUnitCents: number | null; opportunity: { deliveryCostCents: number | null } },
    q: SupplierQuote & { supplier: { id: string; name: string } },
  ): Promise<SupplierQuoteView> {
    const evaluation =
      item.estimatedUnitCents === null
        ? null
        : await this.radar
            .evaluate(organizationId, {
              quantity: Math.max(1, Math.round(item.quantity.toNumber())),
              bidUnitPriceCents: item.estimatedUnitCents,
              supplierUnitCostCents: q.unitCostCents,
              // Frete do fornecedor + o custo de levar ao órgão, preenchido no plano de entrega.
              freightCents: q.freightCents + (item.opportunity.deliveryCostCents ?? 0),
              supplierPaymentTermDays: q.paymentTermDays,
            })
            .catch(() => null);
    return {
      id: q.id,
      supplier: q.supplier,
      unitCostCents: q.unitCostCents,
      freightCents: q.freightCents,
      deliveryCostCents: item.opportunity.deliveryCostCents,
      paymentTermDays: q.paymentTermDays,
      validUntil: q.validUntil ? toDateKey(q.validUntil) : null,
      url: q.url,
      notes: q.notes,
      createdAt: q.createdAt.toISOString(),
      evaluation,
    };
  }

  private async findSupplier(organizationId: string, id: string): Promise<Supplier> {
    const row = await this.prisma.supplier.findFirst({ where: { id, organizationId } });
    if (!row) throw new NotFoundException('Fornecedor não encontrado');
    return row;
  }

  private async findItem(organizationId: string, opportunityId: string, itemId: string) {
    const item = await this.prisma.procurementItem.findFirst({
      where: { id: itemId, opportunityId, organizationId },
      select: { quantity: true, estimatedUnitCents: true, opportunity: { select: { deliveryCostCents: true } } },
    });
    if (!item) throw new NotFoundException('Item não encontrado');
    return item;
  }

  private audit(organizationId: string, actor: OpsGovActor, action: string, resource: string) {
    return this.auditService.log({ actorType: actor.type, actorId: actor.id, organizationId, action, resource });
  }
}

function clean<T extends object>(dto: T): T {
  return Object.fromEntries(Object.entries(dto).map(([k, v]) => [k, typeof v === 'string' ? v.trim() || null : v])) as T;
}

function toSupplierView(row: Supplier): SupplierView {
  return {
    id: row.id,
    name: row.name,
    cnpj: row.cnpj,
    email: row.email,
    phone: row.phone,
    website: row.website,
    paymentTermDays: row.paymentTermDays,
    notes: row.notes,
  };
}
