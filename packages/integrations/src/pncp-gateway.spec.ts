import { PncpGatewayService, mapPncpDispensa, mapPncpItem } from './pncp-gateway';

const rawDispensa = {
  numeroControlePNCP: '51885242000140-1-000059/2026',
  anoCompra: 2026,
  sequencialCompra: 59,
  objetoCompra: 'Aquisição de luvas',
  valorTotalEstimado: 39330.0,
  dataAberturaProposta: '2026-01-15T14:48:00',
  dataEncerramentoProposta: '2026-12-30T14:54:00',
  modoDisputaNome: 'Dispensa Com Disputa',
  amparoLegal: { nome: 'Lei 14.133/2021, Art. 75, II' },
  linkSistemaOrigem: 'contratosgov.com.br/Transparencia/x',
  orgaoEntidade: { cnpj: '51885242000140', razaoSocial: 'MUNICIPIO DE CAMPINAS' },
  unidadeOrgao: { municipioNome: 'Campinas', ufSigla: 'SP', nomeUnidade: 'PREFEITURA' },
};

describe('mapPncpDispensa', () => {
  it('mapeia a contratação e converte valor para centavos', () => {
    expect(mapPncpDispensa(rawDispensa)).toEqual(
      expect.objectContaining({
        controlNumber: '51885242000140-1-000059/2026',
        orgCnpj: '51885242000140',
        city: 'Campinas',
        uf: 'SP',
        estimatedTotalCents: 3_933_000,
        sourceUrl: 'https://contratosgov.com.br/Transparencia/x',
        pncpUrl: 'https://pncp.gov.br/app/editais/51885242000140/2026/59',
      }),
    );
  });

  it('descarta registro sem identificação', () => {
    expect(mapPncpDispensa({ ...rawDispensa, numeroControlePNCP: null })).toBeNull();
    expect(mapPncpDispensa('lixo')).toBeNull();
  });
});

describe('mapPncpItem', () => {
  it('mapeia item, tipo e exclusividade ME/EPP', () => {
    expect(
      mapPncpItem({
        numeroItem: 1,
        descricao: 'LUVA NITRÍLICA',
        quantidade: 500,
        unidadeMedida: 'CX',
        valorUnitarioEstimado: 19.9,
        valorTotal: 9950,
        materialOuServico: 'M',
        tipoBeneficioNome: 'Participação exclusiva para ME/EPP',
      }),
    ).toEqual({
      number: 1,
      description: 'LUVA NITRÍLICA',
      quantity: 500,
      unit: 'CX',
      estimatedUnitCents: 1_990,
      estimatedTotalCents: 995_000,
      kind: 'MATERIAL',
      meEppOnly: true,
      status: null,
    });
  });
});

describe('PncpGatewayService', () => {
  it('monta a consulta de dispensas abertas e valida parâmetros', async () => {
    const fetchImpl = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ data: [rawDispensa, {}], totalPaginas: 3 }),
    });
    const gateway = new PncpGatewayService(fetchImpl as unknown as typeof fetch);
    const page = await gateway.listOpenDispensas({ uf: 'SP', closingUntil: '2026-12-31', page: 1 });
    expect(page.items).toHaveLength(1);
    expect(page.totalPages).toBe(3);
    const url = String(fetchImpl.mock.calls[0][0]);
    expect(url).toContain('codigoModalidadeContratacao=8');
    expect(url).toContain('dataFinal=20261231');
    expect(url).toContain('uf=SP');
    await expect(gateway.listOpenDispensas({ uf: 'SP&x=1', closingUntil: '2026-12-31', page: 1 })).rejects.toThrow();
    await expect(gateway.listItems('../x', 2026, 1)).rejects.toThrow();
  });

  it('trata 204 como lista vazia e erro HTTP como falha', async () => {
    const empty = new PncpGatewayService(jest.fn().mockResolvedValue({ ok: true, status: 204 }) as unknown as typeof fetch);
    expect(await empty.listItems('51885242000140', 2026, 59)).toEqual([]);
    const failing = new PncpGatewayService(jest.fn().mockResolvedValue({ ok: false, status: 500 }) as unknown as typeof fetch);
    await expect(failing.listItems('51885242000140', 2026, 59)).rejects.toThrow('PNCP respondeu 500');
  });

  it('listDocuments devolve só documentos ativos hospedados no PNCP', async () => {
    const fetchImpl = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => [
        { titulo: 'Edital', tipoDocumentoNome: 'Aviso de Contratação Direta', url: 'https://pncp.gov.br/pncp-api/v1/orgaos/1/compras/2026/1/arquivos/1', statusAtivo: true, dataPublicacaoPncp: '2026-12-10T15:39:06' },
        { titulo: 'Removido', url: 'https://pncp.gov.br/x', statusAtivo: false },
        { titulo: 'Fora', url: 'https://evil.example/x.pdf', statusAtivo: true },
      ],
    });
    const docs = await new PncpGatewayService(fetchImpl as never).listDocuments('46341038000129', 2026, 821);
    expect(docs).toEqual([
      { title: 'Edital', kind: 'Aviso de Contratação Direta', url: 'https://pncp.gov.br/pncp-api/v1/orgaos/1/compras/2026/1/arquivos/1', publishedAt: '2026-12-10T15:39:06' },
    ]);
  });
});
