import { ForbiddenException } from '@nestjs/common';
import type { PrismaService } from '../../../infrastructure/database/prisma.service';
import type { DispensaRadarService } from '../../opsgov/dispensa-radar.service';
import { EvaluateDispensaMarginTool } from './evaluate-dispensa-margin.tool';
import { ListDispensasTool } from './list-dispensas.tool';

const ctx = (role: string) => ({ organizationId: 'org-1', userId: 'u-1', role }) as never;

describe('list_dispensas', () => {
  it('filtra pela organização do contexto, só dispensas abertas que ainda não fecharam', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const tool = new ListDispensasTool({ procurementOpportunity: { findMany } } as unknown as PrismaService);
    const now = new Date('2026-12-15T12:00:00Z');
    await tool.execute({ closingWithinDays: 3 }, ctx('MEMBER'), now);
    const where = findMany.mock.calls[0][0].where;
    expect(where.organizationId).toBe('org-1');
    expect(where.modality).toBe('DISPENSA');
    expect(where.proposalClosesAt).toEqual({ gt: now, lte: new Date('2026-12-18T12:00:00Z') });
    expect(tool.inputSchema.properties).not.toHaveProperty('organizationId');
  });
});

describe('evaluate_dispensa_margin', () => {
  const radar = { evaluate: jest.fn().mockResolvedValue({ viable: true }) };
  const tool = new EvaluateDispensaMarginTool(radar as unknown as DispensaRadarService);
  const input = { quantity: 1, bidUnitPriceCents: 100000, supplierUnitCostCents: 70000, supplierPaymentTermDays: 28 };

  it('membro comum não vê margem', async () => {
    await expect(tool.execute(input, ctx('MEMBER'))).rejects.toBeInstanceOf(ForbiddenException);
    expect(radar.evaluate).not.toHaveBeenCalled();
  });

  it('gerente calcula com a política da própria organização', async () => {
    await tool.execute(input, ctx('MANAGER'));
    expect(radar.evaluate).toHaveBeenCalledWith('org-1', { ...input, freightCents: 0 });
  });
});
