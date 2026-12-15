import { NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { DISPENSA_STANDARD_REQUIREMENTS } from '@opsmind/shared-types';
import type { PncpGateway } from '@opsmind/integrations';
import type { PrismaService } from '../../infrastructure/database/prisma.service';
import type { AuditService } from '../audit/audit.service';
import { DispensaPlanService } from './dispensa-plan.service';
import type { ProcurementService } from './procurement.service';

const actor = { type: 'USER' as const, id: 'u-1' };

function setup(row: unknown, existing: string[] = []) {
  const prisma = { procurementOpportunity: { findFirst: jest.fn().mockResolvedValue(row), update: jest.fn() } };
  const procurement = {
    getOpportunity: jest.fn().mockResolvedValue({ requirements: existing.map((description) => ({ description })) }),
    addRequirement: jest.fn().mockResolvedValue({}),
  };
  const pncp = { listDocuments: jest.fn().mockResolvedValue([{ title: 'Edital' }]) };
  const audit = { log: jest.fn() };
  const service = new DispensaPlanService(
    prisma as unknown as PrismaService,
    audit as unknown as AuditService,
    procurement as unknown as ProcurementService,
    pncp as unknown as PncpGateway,
  );
  return { service, prisma, procurement, pncp };
}

describe('DispensaPlanService', () => {
  it('lê o número de controle do PNCP para buscar os anexos', async () => {
    const { service, pncp } = setup({ source: 'PNCP', sourceRef: '46341038000129-1-000821/2026' });
    await service.documents('org-1', 'opp-1');
    expect(pncp.listDocuments).toHaveBeenCalledWith('46341038000129', 2026, 821);
  });

  it('licitação cadastrada à mão não tem anexos no PNCP', async () => {
    const { service, pncp } = setup({ source: null, sourceRef: null });
    expect(await service.documents('org-1', 'opp-1')).toEqual([]);
    expect(pncp.listDocuments).not.toHaveBeenCalled();
  });

  it('PNCP fora do ar vira 503, não 500', async () => {
    const { service, pncp } = setup({ source: 'PNCP', sourceRef: '46341038000129-1-000821/2026' });
    pncp.listDocuments.mockRejectedValue(new Error('PNCP respondeu 500'));
    await expect(service.documents('org-1', 'opp-1')).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('licitação de outra organização não é encontrada', async () => {
    const { service } = setup(null);
    await expect(service.documents('org-1', 'opp-x')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('checklist padrão não repete o que já existe', async () => {
    const { service, procurement } = setup({}, ['CRF do FGTS']);
    await service.applyStandardChecklist('org-1', 'opp-1', actor);
    expect(procurement.addRequirement).toHaveBeenCalledTimes(DISPENSA_STANDARD_REQUIREMENTS.length - 1);
  });
});
