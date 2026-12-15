import { ConflictException } from '@nestjs/common';
import type { PrismaService } from '../../infrastructure/database/prisma.service';
import type { AuditService } from '../audit/audit.service';
import { FulfillmentService } from './fulfillment.service';

const actor = { type: 'USER' as const, id: 'u-1' };
const day = (d: string) => new Date(`${d}T00:00:00Z`);

function setup(status: string, events: Array<{ stage: string; occurredOn: Date }> = []) {
  const prisma = {
    procurementOpportunity: { findFirst: jest.fn().mockResolvedValue({ status }) },
    procurementFulfillmentEvent: {
      findMany: jest.fn().mockResolvedValue(events.map((e, i) => ({ id: `e${i}`, dueDate: null, documentNumber: null, amountCents: null, notes: null, ...e }))),
      create: jest.fn().mockResolvedValue({ stage: 'EMPENHO' }),
    },
  };
  const audit = { log: jest.fn().mockResolvedValue(undefined) };
  return { service: new FulfillmentService(prisma as unknown as PrismaService, audit as unknown as AuditService), prisma };
}

describe('FulfillmentService', () => {
  it('não começa a execução de licitação que não foi ganha', async () => {
    const { service, prisma } = setup('DISPUTA');
    await expect(service.record('org', 'opp', { stage: 'EMPENHO', occurredOn: '2026-12-16' }, actor)).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.procurementFulfillmentEvent.create).not.toHaveBeenCalled();
  });

  it('não pula etapa', async () => {
    const { service } = setup('GANHA', [{ stage: 'EMPENHO', occurredOn: day('2026-12-16') }]);
    await expect(service.record('org', 'opp', { stage: 'ENTREGA', occurredOn: '2026-12-20' }, actor)).rejects.toThrow(
      'A próxima etapa é PEDIDO_FORNECEDOR',
    );
  });

  it('grava a próxima etapa em ordem', async () => {
    const { service, prisma } = setup('GANHA');
    await service.record('org', 'opp', { stage: 'EMPENHO', occurredOn: '2026-12-16', dueDate: '2026-12-26', documentNumber: ' 2026NE000123 ' }, actor);
    expect(prisma.procurementFulfillmentEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ stage: 'EMPENHO', documentNumber: '2026NE000123', actorType: 'USER' }),
    });
  });
});
