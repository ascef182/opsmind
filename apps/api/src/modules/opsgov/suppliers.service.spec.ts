import { ConflictException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@opsmind/database';
import type { PrismaService } from '../../infrastructure/database/prisma.service';
import type { AuditService } from '../audit/audit.service';
import type { DispensaRadarService } from './dispensa-radar.service';
import { SuppliersService } from './suppliers.service';

const actor = { type: 'USER' as const, id: 'u-1' };

function setup(item: unknown = { quantity: new Prisma.Decimal(2), estimatedUnitCents: 100000, opportunity: { deliveryCostCents: null } }) {
  const prisma = {
    supplier: {
      findMany: jest.fn().mockResolvedValue([]),
      findFirst: jest.fn().mockResolvedValue({ id: 'sup-1' }),
      create: jest.fn(),
      update: jest.fn(),
    },
    procurementItem: { findFirst: jest.fn().mockResolvedValue(item) },
    supplierQuote: {
      findMany: jest.fn().mockResolvedValue([]),
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => ({
        id: 'q-1',
        ...data,
        createdAt: new Date('2026-12-15T12:00:00Z'),
        supplier: { id: 'sup-1', name: 'Atacado X' },
      })),
      deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
    },
  };
  const audit = { log: jest.fn().mockResolvedValue(undefined) };
  const radar = { evaluate: jest.fn().mockResolvedValue({ viable: true }) };
  const service = new SuppliersService(
    prisma as unknown as PrismaService,
    audit as unknown as AuditService,
    radar as unknown as DispensaRadarService,
  );
  return { service, prisma, radar };
}

describe('SuppliersService', () => {
  it('nome repetido vira conflito', async () => {
    const { service, prisma } = setup();
    prisma.supplier.create.mockRejectedValue({ code: 'P2002' });
    await expect(service.create('org-1', { name: 'Atacado X' }, actor)).rejects.toBeInstanceOf(ConflictException);
  });

  it('cotação calcula a margem com o lance no valor estimado do item', async () => {
    const { service, radar } = setup();
    const view = await service.createQuote(
      'org-1',
      'opp-1',
      'item-1',
      { supplierId: 'sup-1', unitCostCents: 80000, freightCents: 2000, paymentTermDays: 28 },
      actor,
    );
    expect(radar.evaluate).toHaveBeenCalledWith('org-1', {
      quantity: 2,
      bidUnitPriceCents: 100000,
      supplierUnitCostCents: 80000,
      freightCents: 2000,
      supplierPaymentTermDays: 28,
    });
    expect(view.evaluation).toEqual({ viable: true });
  });

  it('item de outra licitação ou organização não é encontrado', async () => {
    const { service } = setup(null);
    await expect(service.listQuotes('org-1', 'opp-1', 'item-x')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('apagar cotação inexistente dá 404', async () => {
    const { service } = setup();
    await expect(service.removeQuote('org-1', 'opp-1', 'item-1', 'q-x', actor)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('custo de entrega do plano soma ao frete na conta de margem', async () => {
    const { service, radar } = setup({ quantity: new Prisma.Decimal(2), estimatedUnitCents: 100000, opportunity: { deliveryCostCents: 3000 } });
    await service.createQuote('org-1', 'opp-1', 'item-1', { supplierId: 'sup-1', unitCostCents: 80000, freightCents: 2000, paymentTermDays: 28 }, actor);
    expect(radar.evaluate.mock.calls[0][1].freightCents).toBe(5000);
  });
});
