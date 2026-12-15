/**
 * Consulta pública do PNCP (sem chave). Só dispensas (modalidade 8) com
 * recebimento de proposta aberto; os itens vêm de uma segunda chamada por compra.
 */
export const PNCP_BASE_URL = 'https://pncp.gov.br/api';
export const PNCP_MODALIDADE_DISPENSA = 8;
const PAGE_SIZE = 50;

export interface PncpDispensa {
  controlNumber: string;
  orgCnpj: string;
  orgName: string;
  unitName: string | null;
  city: string | null;
  uf: string | null;
  year: number;
  sequence: number;
  object: string;
  estimatedTotalCents: number | null;
  proposalOpensAt: string | null;
  proposalClosesAt: string | null;
  disputeMode: string | null;
  legalBasis: string | null;
  sourceUrl: string | null;
  pncpUrl: string;
}

export interface PncpItem {
  number: number;
  description: string;
  quantity: number;
  unit: string | null;
  estimatedUnitCents: number | null;
  estimatedTotalCents: number | null;
  kind: 'MATERIAL' | 'SERVICO' | null;
  meEppOnly: boolean;
  status: string | null;
}

export interface PncpDocument {
  title: string;
  kind: string;
  url: string;
  publishedAt: string | null;
}

export interface PncpPage<T> {
  items: T[];
  totalPages: number;
}

type Json = Record<string, unknown>;

const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null);
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const cents = (v: unknown): number | null => {
  const n = num(v);
  return n === null ? null : Math.round(n * 100);
};
const obj = (v: unknown): Json => (v && typeof v === 'object' ? (v as Json) : {});

export function mapPncpDispensa(raw: unknown): PncpDispensa | null {
  const r = obj(raw);
  const org = obj(r.orgaoEntidade);
  const unit = obj(r.unidadeOrgao);
  const controlNumber = str(r.numeroControlePNCP);
  const orgCnpj = str(org.cnpj);
  const year = num(r.anoCompra);
  const sequence = num(r.sequencialCompra);
  const object = str(r.objetoCompra);
  if (!controlNumber || !orgCnpj || year === null || sequence === null || !object) return null;
  const source = str(r.linkSistemaOrigem);
  return {
    controlNumber,
    orgCnpj,
    orgName: str(org.razaoSocial) ?? orgCnpj,
    unitName: str(unit.nomeUnidade),
    city: str(unit.municipioNome),
    uf: str(unit.ufSigla),
    year,
    sequence,
    object,
    estimatedTotalCents: cents(r.valorTotalEstimado),
    proposalOpensAt: str(r.dataAberturaProposta),
    proposalClosesAt: str(r.dataEncerramentoProposta),
    disputeMode: str(r.modoDisputaNome),
    legalBasis: str(obj(r.amparoLegal).nome),
    sourceUrl: source ? (source.startsWith('http') ? source : `https://${source}`) : null,
    pncpUrl: `https://pncp.gov.br/app/editais/${orgCnpj}/${year}/${sequence}`,
  };
}

export function mapPncpItem(raw: unknown): PncpItem | null {
  const r = obj(raw);
  const number = num(r.numeroItem);
  const description = str(r.descricao);
  const quantity = num(r.quantidade);
  if (number === null || !description || quantity === null) return null;
  const kind = str(r.materialOuServico);
  const benefit = str(r.tipoBeneficioNome) ?? '';
  return {
    number,
    description,
    quantity,
    unit: str(r.unidadeMedida),
    estimatedUnitCents: cents(r.valorUnitarioEstimado),
    estimatedTotalCents: cents(r.valorTotal),
    kind: kind === 'M' ? 'MATERIAL' : kind === 'S' ? 'SERVICO' : null,
    meEppOnly: /exclusiva/i.test(benefit),
    status: str(r.situacaoCompraItemNome),
  };
}

export interface PncpGateway {
  listOpenDispensas(params: { uf?: string; closingUntil: string; page: number }): Promise<PncpPage<PncpDispensa>>;
  listItems(orgCnpj: string, year: number, sequence: number): Promise<PncpItem[]>;
  listDocuments(orgCnpj: string, year: number, sequence: number): Promise<PncpDocument[]>;
}

export const PNCP_GATEWAY = Symbol('PNCP_GATEWAY');

export class PncpGatewayService implements PncpGateway {
  constructor(
    private readonly fetchImpl: typeof fetch = fetch,
    private readonly timeoutMs = 30_000,
  ) {}

  async listOpenDispensas(params: { uf?: string; closingUntil: string; page: number }): Promise<PncpPage<PncpDispensa>> {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(params.closingUntil)) throw new Error('closingUntil deve ser AAAA-MM-DD');
    if (params.uf && !/^[A-Z]{2}$/.test(params.uf)) throw new Error('uf inválida');
    const query = new URLSearchParams({
      dataFinal: params.closingUntil.replaceAll('-', ''),
      codigoModalidadeContratacao: String(PNCP_MODALIDADE_DISPENSA),
      pagina: String(Math.max(1, Math.trunc(params.page))),
      tamanhoPagina: String(PAGE_SIZE),
    });
    if (params.uf) query.set('uf', params.uf);
    const body = obj(await this.get(`/consulta/v1/contratacoes/proposta?${query}`));
    const data = Array.isArray(body.data) ? body.data : [];
    return {
      items: data.map(mapPncpDispensa).filter((d): d is PncpDispensa => d !== null),
      totalPages: num(body.totalPaginas) ?? 0,
    };
  }

  async listItems(orgCnpj: string, year: number, sequence: number): Promise<PncpItem[]> {
    if (!/^\d{14}$/.test(orgCnpj) || !Number.isInteger(year) || !Number.isInteger(sequence)) {
      throw new Error('identificação da compra inválida');
    }
    const body = await this.get(`/pncp/v1/orgaos/${orgCnpj}/compras/${year}/${sequence}/itens`);
    return (Array.isArray(body) ? body : []).map(mapPncpItem).filter((i): i is PncpItem => i !== null);
  }

  async listDocuments(orgCnpj: string, year: number, sequence: number): Promise<PncpDocument[]> {
    if (!/^\d{14}$/.test(orgCnpj) || !Number.isInteger(year) || !Number.isInteger(sequence)) {
      throw new Error('identificação da compra inválida');
    }
    const body = await this.get(`/pncp/v1/orgaos/${orgCnpj}/compras/${year}/${sequence}/arquivos`);
    return (Array.isArray(body) ? body : [])
      .map(obj)
      .filter((d) => d.statusAtivo !== false && typeof d.url === 'string' && d.url.startsWith('https://pncp.gov.br/'))
      .map((d) => ({
        title: String(d.titulo ?? d.tipoDocumentoNome ?? 'Documento'),
        kind: String(d.tipoDocumentoNome ?? 'Documento'),
        url: d.url as string,
        publishedAt: typeof d.dataPublicacaoPncp === 'string' ? d.dataPublicacaoPncp : null,
      }));
  }

  private async get(path: string): Promise<unknown> {
    const res = await this.fetchImpl(`${PNCP_BASE_URL}${path}`, {
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(this.timeoutMs),
    });
    if (res.status === 204) return null;
    if (!res.ok) throw new Error(`PNCP respondeu ${res.status}`);
    return res.json();
  }
}
