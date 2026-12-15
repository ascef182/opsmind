import { Injectable, NotFoundException } from '@nestjs/common';
import { buildSupplierInquiryMessage, type SupplierInquiryStatus } from '@opsmind/shared-types';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { AuditService } from '../audit/audit.service';
import type { UpsertSupplierInquiryDto } from './dto/supplier.dto';
import type { OpsGovActor } from './opsgov.types';

export interface SupplierInquiryView {
  id: string;
  supplier: { id: string; name: string; phone: string | null; email: string | null };
  status: SupplierInquiryStatus;
  hasProduct: boolean | null;
  canDeliver: boolean | null;
  paymentTermDays: number | null;
  contactedAt: string | null;
  repliedAt: string | null;
  notes: string | null;
}

const SUPPLIER_SELECT = { select: { id: true, name: true, phone: true, email: true } } as const;

@Injectable()
export class SupplierInquiriesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async list(organizationId: string, opportunityId: string, itemId: string): Promise<SupplierInquiryView[]> {
    await this.findItem(organizationId, opportunityId, itemId);
    const rows = await this.prisma.supplierInquiry.findMany({
      where: { organizationId, itemId },
      include: { supplier: SUPPLIER_SELECT },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map(toView);
  }

  async upsert(
    organizationId: string,
    opportunityId: string,
    itemId: string,
    supplierId: string,
    dto: UpsertSupplierInquiryDto,
    actor: OpsGovActor,
  ): Promise<SupplierInquiryView> {
    await this.findItem(organizationId, opportunityId, itemId);
    const supplier = await this.prisma.supplier.findFirst({ where: { id: supplierId, organizationId }, select: { id: true } });
    if (!supplier) throw new NotFoundException('Fornecedor não encontrado');
    const existing = await this.prisma.supplierInquiry.findUnique({ where: { itemId_supplierId: { itemId, supplierId } } });
    const now = new Date();
    const contactedAt =
      existing?.contactedAt ?? (dto.status === 'A_CONTATAR' ? null : now);
    const answered = dto.status === 'CONFIRMOU' || dto.status === 'RECUSOU';
    const repliedAt = answered ? (existing?.repliedAt ?? now) : null;
    const data = {
      status: dto.status,
      hasProduct: dto.hasProduct ?? null,
      canDeliver: dto.canDeliver ?? null,
      paymentTermDays: dto.paymentTermDays ?? null,
      notes: dto.notes?.trim() || null,
      contactedAt,
      repliedAt,
    };
    const row = await this.prisma.supplierInquiry.upsert({
      where: { itemId_supplierId: { itemId, supplierId } },
      create: { organizationId, itemId, supplierId, ...data },
      update: data,
      include: { supplier: SUPPLIER_SELECT },
    });
    await this.auditService.log({
      actorType: actor.type,
      actorId: actor.id,
      organizationId,
      action: 'opsgov.supplier_inquiry.updated',
      resource: `SupplierInquiry:${row.id}`,
      metadata: { status: dto.status },
    });
    return toView(row);
  }

  async message(organizationId: string, opportunityId: string, itemId: string, supplierId: string): Promise<{ text: string }> {
    const item = await this.prisma.procurementItem.findFirst({
      where: { id: itemId, opportunityId, organizationId },
      select: {
        description: true,
        quantity: true,
        unit: true,
        opportunity: { select: { deliveryAddress: true, deliveryDeadlineDays: true } },
      },
    });
    if (!item) throw new NotFoundException('Item não encontrado');
    const supplier = await this.prisma.supplier.findFirst({ where: { id: supplierId, organizationId }, select: { name: true } });
    if (!supplier) throw new NotFoundException('Fornecedor não encontrado');
    const [profile, org] = await Promise.all([
      this.prisma.companyProfile.findFirst({ where: { organizationId }, select: { nomeFantasia: true, razaoSocial: true } }),
      this.prisma.organization.findUnique({ where: { id: organizationId }, select: { name: true } }),
    ]);
    return {
      text: buildSupplierInquiryMessage({
        supplierName: supplier.name,
        companyName: profile?.nomeFantasia ?? profile?.razaoSocial ?? org?.name ?? 'nossa empresa',
        itemDescription: item.description,
        quantity: item.quantity.toNumber(),
        unit: item.unit,
        deliveryPlace: item.opportunity.deliveryAddress,
        deadlineDays: item.opportunity.deliveryDeadlineDays,
      }),
    };
  }

  private async findItem(organizationId: string, opportunityId: string, itemId: string) {
    const item = await this.prisma.procurementItem.findFirst({ where: { id: itemId, opportunityId, organizationId }, select: { id: true } });
    if (!item) throw new NotFoundException('Item não encontrado');
  }
}

function toView(row: {
  id: string;
  status: string;
  hasProduct: boolean | null;
  canDeliver: boolean | null;
  paymentTermDays: number | null;
  contactedAt: Date | null;
  repliedAt: Date | null;
  notes: string | null;
  supplier: { id: string; name: string; phone: string | null; email: string | null };
}): SupplierInquiryView {
  return {
    id: row.id,
    supplier: row.supplier,
    status: row.status as SupplierInquiryStatus,
    hasProduct: row.hasProduct,
    canDeliver: row.canDeliver,
    paymentTermDays: row.paymentTermDays,
    contactedAt: row.contactedAt?.toISOString() ?? null,
    repliedAt: row.repliedAt?.toISOString() ?? null,
    notes: row.notes,
  };
}
