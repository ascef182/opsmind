import { NotFoundException } from '@nestjs/common';
import type { PrismaService } from '../../infrastructure/database/prisma.service';
import type { AuditService } from '../audit/audit.service';
import { SupplierInquiriesService } from './supplier-inquiries.service';

const actor = { type: 'USER' as const, id: 'u-1' };
const supplier = { id: 's-1', name: 'Atacado X', phone: null, email: null };

function setup(existing: unknown = null, item: unknown = { id: 'i-1' }) {
  const prisma = {
    procurementItem: { findFirst: jest.fn().mockResolvedValue(item) },
    supplier: { findFirst: jest.fn().mockResolvedValue({ id: 's-1' }) },
    supplierInquiry: {
      findUnique: jest.fn().mockResolvedValue(existing),
      upsert: jest.fn().mockImplementation(({ create }) => Promise.resolve({ id: 'q-1', supplier, ...create })),
    },
  };
  const service = new SupplierInquiriesService(prisma as unknown as PrismaService, { log: jest.fn() } as unknown as AuditService);
  return { service, prisma };
}

describe('SupplierInquiriesService', () => {
  it('"a contatar" não marca data de contato', async () => {
    const { service } = setup();
    const view = await service.upsert('org', 'opp', 'i-1', 's-1', { status: 'A_CONTATAR' }, actor);
    expect(view.contactedAt).toBeNull();
    expect(view.repliedAt).toBeNull();
  });

  it('confirmar grava a data de resposta e mantém a do primeiro contato', async () => {
    const first = new Date('2026-12-10T10:00:00Z');
    const { service } = setup({ contactedAt: first, repliedAt: null });
    const view = await service.upsert('org', 'opp', 'i-1', 's-1', { status: 'CONFIRMOU', hasProduct: true, canDeliver: true, paymentTermDays: 28 }, actor);
    expect(view.contactedAt).toBe(first.toISOString());
    expect(view.repliedAt).not.toBeNull();
    expect(view.paymentTermDays).toBe(28);
  });

  it('item de outra organização não é encontrado', async () => {
    const { service } = setup(null, null);
    await expect(service.list('org', 'opp', 'i-x')).rejects.toBeInstanceOf(NotFoundException);
  });
});
