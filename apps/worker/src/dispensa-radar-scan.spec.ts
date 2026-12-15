jest.mock('./tenant-context', () => ({
  withTenantContext: jest.fn((_prisma: unknown, _orgId: string, fn: (tx: unknown) => unknown) => fn(currentTx)),
}));
jest.mock('@sentry/node', () => ({ captureException: jest.fn() }));

import type { PncpDispensa, PncpGateway, PncpItem } from '@opsmind/integrations';
import { scanDispensaRadar } from './dispensa-radar-scan';

let currentTx: ReturnType<typeof buildTx>;

function buildTx(existing: { id: string; status: string } | null = null) {
  return {
    procurementOpportunity: {
      findUnique: jest.fn().mockResolvedValue(existing),
      create: jest.fn().mockResolvedValue({ id: 'opp-new' }),
      update: jest.fn().mockResolvedValue({}),
    },
    procurementItem: { createMany: jest.fn().mockResolvedValue({ count: 1 }) },
    dispensaRadarSettings: { update: jest.fn().mockResolvedValue({}) },
    membership: { findMany: jest.fn().mockResolvedValue([{ userId: 'owner' }]) },
    notification: { createMany: jest.fn().mockResolvedValue({ count: 1 }) },
  };
}

const settings = {
  organizationId: 'org-1',
  enabled: true,
  ufs: ['SP'],
  keywords: [],
  minValueCents: 50_000,
  maxValueCents: 500_000,
};

function dispensa(over: Partial<PncpDispensa> = {}): PncpDispensa {
  return {
    controlNumber: 'ctrl-1',
    orgCnpj: '46341038000129',
    orgName: 'MUNICIPIO DE PIRACICABA',
    unitName: null,
    city: 'Piracicaba',
    uf: 'SP',
    year: 2026,
    sequence: 821,
    object: 'Aquisição de geladeira e forno de micro-ondas.',
    estimatedTotalCents: 430_967,
    proposalOpensAt: null,
    proposalClosesAt: '2026-12-16T23:59:00',
    disputeMode: 'Dispensa Com Disputa',
    legalBasis: null,
    sourceUrl: null,
    pncpUrl: 'https://pncp.gov.br/app/editais/46341038000129/2026/821',
    ...over,
  };
}

const geladeira: PncpItem = {
  number: 1,
  description: 'Geladeira',
  quantity: 1,
  unit: 'UN',
  estimatedUnitCents: 350_167,
  estimatedTotalCents: 350_167,
  kind: 'MATERIAL',
  meEppOnly: false,
  status: null,
};

function gateway(list: PncpDispensa[], items: PncpItem[] = [geladeira]): jest.Mocked<PncpGateway> {
  return {
    listOpenDispensas: jest.fn().mockResolvedValue({ items: list, totalPages: 1 }),
    listItems: jest.fn().mockResolvedValue(items),
    listDocuments: jest.fn().mockResolvedValue([]),
  };
}

const NOW = new Date('2026-12-15T15:00:00Z');

function prisma() {
  return { dispensaRadarSettings: { findMany: jest.fn().mockResolvedValue([settings]) } };
}

describe('scanDispensaRadar', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    currentTx = buildTx();
  });

  it('não chama o PNCP quando nenhuma organização ligou o radar', async () => {
    const p = { dispensaRadarSettings: { findMany: jest.fn().mockResolvedValue([]) } };
    const g = gateway([]);
    expect(await scanDispensaRadar(p as never, g, NOW)).toEqual({ organizations: 0, created: 0, refreshed: 0 });
    expect(g.listOpenDispensas).not.toHaveBeenCalled();
  });

  it('importa dispensa com palavra-chave, prazo aberto e item na faixa, em RADAR, e avisa OWNER/ADMIN', async () => {
    const result = await scanDispensaRadar(prisma() as never, gateway([dispensa()]), NOW);
    expect(result.created).toBe(1);
    const data = currentTx.procurementOpportunity.create.mock.calls[0][0].data;
    expect(data).toEqual(
      expect.objectContaining({
        modality: 'DISPENSA',
        source: 'PNCP',
        sourceRef: 'ctrl-1',
        actorType: 'SYSTEM',
        proposalClosesAt: new Date('2026-12-17T02:59:00Z'),
        proposalDeadline: new Date('2026-12-16T00:00:00Z'),
      }),
    );
    expect(currentTx.procurementItem.createMany).toHaveBeenCalledWith(expect.objectContaining({ skipDuplicates: true }));
    expect(currentTx.notification.createMany.mock.calls[0][0].data[0]).toEqual(
      expect.objectContaining({ type: 'opsgov.dispensa_found', userId: 'owner' }),
    );
  });

  it('ignora prazo vencido, objeto sem palavra-chave e compra sem item na faixa', async () => {
    const g = gateway(
      [
        dispensa({ controlNumber: 'a', proposalClosesAt: '2026-12-15T08:00:00' }),
        dispensa({ controlNumber: 'b', object: 'Serviço de engenharia' }),
      ],
      [{ ...geladeira, estimatedTotalCents: 900_000 }],
    );
    const result = await scanDispensaRadar(prisma() as never, g, NOW);
    expect(result.created).toBe(0);
    expect(g.listItems).not.toHaveBeenCalled();
    expect(currentTx.notification.createMany).not.toHaveBeenCalled();

    const g2 = gateway([dispensa()], [{ ...geladeira, estimatedTotalCents: 900_000 }]);
    expect((await scanDispensaRadar(prisma() as never, g2, NOW)).created).toBe(0);
  });

  it('ignora compra cujos itens na faixa são serviço', async () => {
    const g = gateway([dispensa()], [{ ...geladeira, kind: 'SERVICO' }]);
    expect((await scanDispensaRadar(prisma() as never, g, NOW)).created).toBe(0);
  });

  it('nunca mexe em oportunidade que alguém já tirou de RADAR', async () => {
    currentTx = buildTx({ id: 'opp-1', status: 'PROPOSTA' });
    const result = await scanDispensaRadar(prisma() as never, gateway([dispensa()]), NOW);
    expect(result).toEqual({ organizations: 1, created: 0, refreshed: 0 });
    expect(currentTx.procurementOpportunity.update).not.toHaveBeenCalled();
    expect(currentTx.procurementItem.createMany).not.toHaveBeenCalled();
  });

  it('atualiza prazo de oportunidade ainda em RADAR sem notificar de novo', async () => {
    currentTx = buildTx({ id: 'opp-1', status: 'RADAR' });
    const result = await scanDispensaRadar(prisma() as never, gateway([dispensa()]), NOW);
    expect(result.refreshed).toBe(1);
    expect(currentTx.notification.createMany).not.toHaveBeenCalled();
  });
});
