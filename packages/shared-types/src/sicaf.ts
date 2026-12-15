import type { CertificateType } from './compliance-calendar';

// Base de conhecimento do SICAF (Sistema de Cadastramento Unificado de Fornecedores).
// Fonte: IN SEGES/MP nº 3/2018 e Manual do SICAF do Portal de Compras. Só conhecimento
// público: os dados de cada empresa ficam no banco (sicaf_profiles / sicaf_levels).

export const SICAF_LEVELS = [1, 2, 3, 4, 5, 6] as const;
export type SicafLevel = (typeof SICAF_LEVELS)[number];

export const SICAF_LEVEL_STATUSES = ['NAO_INICIADO', 'EM_ANDAMENTO', 'VALIDADO'] as const;
export type SicafLevelStatus = (typeof SICAF_LEVEL_STATUSES)[number];

export interface SicafLevelInfo {
  level: SicafLevel;
  title: string;
  summary: string;
  documents: string[];
  /** Certidões que o nível comprova no checklist de habilitação. */
  certificateTypes: CertificateType[];
  meiNotes: string | null;
}

export const SICAF_LEVEL_INFO: Record<SicafLevel, SicafLevelInfo> = {
  1: {
    level: 1,
    title: 'Credenciamento',
    summary: 'Cadastro básico, feito com a conta gov.br vinculada ao CNPJ. Sem ele não dá para enviar proposta no Compras.gov.br.',
    documents: [
      'CNPJ e dados do fornecedor',
      'Contato principal e endereço',
      'Responsável legal',
      'Responsável pelo cadastro',
      'Linhas de fornecimento (material ou serviço)',
    ],
    certificateTypes: [],
    meiNotes: 'Linhas de fornecimento de material devem bater com os CNAEs do CCMEI.',
  },
  2: {
    level: 2,
    title: 'Habilitação jurídica',
    summary: 'Comprova que a empresa existe e quem a representa.',
    documents: ['Ato constitutivo (para MEI, o CCMEI)', 'Documento do responsável legal'],
    certificateTypes: [],
    meiNotes: 'O CCMEI substitui contrato social.',
  },
  3: {
    level: 3,
    title: 'Regularidade fiscal e trabalhista federal',
    summary:
      'Receita Federal/PGFN, FGTS e Justiça do Trabalho. A CND federal vem automática por interoperabilidade quando o CPF/CNPJ está regular e ativo na Receita.',
    documents: [
      'CND federal (Receita/PGFN): automática no SICAF; só pela internet',
      'CPEN por decisão judicial: o fornecedor inclui no SICAF (Portaria Conjunta RFB/PGFN nº 103/2021)',
      'CRF do FGTS (Caixa)',
      'CNDT (Justiça do Trabalho)',
    ],
    certificateTypes: ['CND_FEDERAL', 'FGTS_CRF', 'CNDT_TRABALHISTA'],
    meiNotes: null,
  },
  4: {
    level: 4,
    title: 'Regularidade fiscal estadual, distrital e municipal',
    summary: 'Certidões de débitos do estado e do município da sede.',
    documents: ['Certidão estadual (SEFAZ e dívida ativa do estado)', 'Certidão municipal de tributos mobiliários'],
    certificateTypes: ['ESTADUAL', 'MUNICIPAL'],
    meiNotes: 'MEI de comércio em SP costuma ter inscrição estadual; confira na SEFAZ-SP.',
  },
  5: {
    level: 5,
    title: 'Qualificação técnica',
    summary: 'Atestados de capacidade técnica e registros em conselhos, quando o edital exigir.',
    documents: ['Atestados de capacidade técnica', 'Registro no conselho profissional, se houver'],
    certificateTypes: [],
    meiNotes: 'Para revenda de bens costuma ser dispensável; preencha quando tiver o primeiro atestado.',
  },
  6: {
    level: 6,
    title: 'Qualificação econômico-financeira',
    summary: 'Saúde financeira: balanço e certidão de falência e recuperação judicial.',
    documents: ['Certidão negativa de falência e recuperação judicial', 'Balanço patrimonial'],
    certificateTypes: ['FALENCIA'],
    meiNotes: 'MEI é dispensado de balanço (LC 123/2006, art. 68), mas a certidão de falência pode ser pedida.',
  },
};

/** Nível do SICAF que comprova a certidão, ou null se nenhum cobre. */
export function sicafLevelForCertificate(type: CertificateType): SicafLevel | null {
  for (const level of SICAF_LEVELS) {
    if (SICAF_LEVEL_INFO[level].certificateTypes.includes(type)) return level;
  }
  return null;
}

/** Nível validado no SICAF, com a validade que o próprio SICAF mostra. */
export interface SicafValidatedLevel {
  level: SicafLevel;
  validUntil: string;
}

/** O nível validado que cobre a certidão na data, ou null. */
export function sicafCoverage(
  levels: readonly SicafValidatedLevel[],
  type: CertificateType,
  date: string,
): SicafValidatedLevel | null {
  const level = sicafLevelForCertificate(type);
  if (level === null) return null;
  return levels.find((l) => l.level === level && l.validUntil >= date) ?? null;
}
