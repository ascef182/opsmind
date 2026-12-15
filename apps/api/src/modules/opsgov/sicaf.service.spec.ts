import { BadRequestException } from '@nestjs/common';
import type { PrismaService } from '../../infrastructure/database/prisma.service';
import type { AuditService } from '../audit/audit.service';
import { SicafService } from './sicaf.service';

function setup(levels: Array<{ level: number; status: string; validUntil: Date | null; notes: string | null }> = []) {
  const prisma = {
    sicafLevel: {
      findMany: jest.fn().mockResolvedValue(levels),
      upsert: jest.fn().mockResolvedValue({}),
    },
    sicafProfile: {
      findUnique: jest.fn().mockResolvedValue(null),
      upsert: jest.fn(async ({ create }: { create: Record<string, unknown> }) => ({ ...create, updatedAt: new Date('2026-12-15T12:00:00Z') })),
    },
  };
  const audit = { log: jest.fn().mockResolvedValue(undefined) };
  const service = new SicafService(prisma as unknown as PrismaService, audit as unknown as AuditService);
  return { service, prisma, audit };
}

const actor = { type: 'USER' as const, id: 'u-1' };

describe('SicafService', () => {
  it('lista os 6 níveis, com os não preenchidos como NAO_INICIADO', async () => {
    const { service } = setup([{ level: 2, status: 'VALIDADO', validUntil: new Date('2027-06-01T00:00:00Z'), notes: null }]);
    const levels = await service.listLevels('org-1');
    expect(levels).toHaveLength(6);
    expect(levels[1]).toEqual(expect.objectContaining({ level: 2, status: 'VALIDADO', validUntil: '2027-06-01' }));
    expect(levels[2]).toEqual(expect.objectContaining({ level: 3, status: 'NAO_INICIADO', certificateTypes: ['CND_FEDERAL', 'FGTS_CRF', 'CNDT_TRABALHISTA'] }));
  });

  it('não aceita nível validado sem validade nem nível fora de 1 a 6', async () => {
    const { service, prisma } = setup();
    await expect(service.updateLevel('org-1', 3, { status: 'VALIDADO' }, actor)).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.updateLevel('org-1', 7, { status: 'EM_ANDAMENTO' }, actor)).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.sicafLevel.upsert).not.toHaveBeenCalled();
  });

  it('auditoria da ficha registra só os nomes dos campos, nunca o CPF', async () => {
    const { service, audit } = setup();
    await service.updateProfile('org-1', { legalRepCpf: '12345678909', legalRepName: ' Fulana ' }, actor);
    const logged = JSON.stringify(audit.log.mock.calls[0][0]);
    expect(logged).not.toContain('12345678909');
    expect(logged).toContain('legalRepCpf');
  });
});
