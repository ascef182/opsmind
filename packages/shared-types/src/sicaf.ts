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
    summary:
      'Comprova que a empresa existe e quem a representa. O quadro societário vem da Receita por interoperabilidade.',
    documents: [
      'Para MEI: o CCMEI (o SICAF chama de documento SIMEI)',
      'Responsável legal, com documento de identidade válido em todo o país',
      'Cônjuge de sócios e dirigentes, quando houver (orientação do TCU para achar parentesco e sócios comuns)',
    ],
    certificateTypes: [],
    meiNotes: 'O CCMEI substitui registro comercial e contrato social.',
  },
  3: {
    level: 3,
    title: 'Regularidade fiscal e trabalhista federal',
    summary:
      'Receita Federal/PGFN, FGTS e Justiça do Trabalho. Para cada um o SICAF pede o tipo de comprovante (certidão ou decisão judicial), a validade e o PDF. A CND federal vem automática por interoperabilidade quando o CPF/CNPJ está regular e ativo na Receita.',
    documents: [
      'CND federal (Receita/PGFN): automática no SICAF; só pela internet',
      'CPEN por decisão judicial: o fornecedor inclui no SICAF (Portaria Conjunta RFB/PGFN nº 103/2021)',
      'CRF do FGTS (Caixa)',
      'CNDT (TST): também pede o código de controle da certidão',
    ],
    certificateTypes: ['CND_FEDERAL', 'FGTS_CRF', 'CNDT_TRABALHISTA'],
    meiNotes: null,
  },
  4: {
    level: 4,
    title: 'Regularidade fiscal estadual, distrital e municipal',
    summary:
      'Inscrição estadual e municipal (com comprovante) e certidões de regularidade do estado e do município. Tipo de comprovante: certidão, decisão judicial ou isenção, com código de controle, validade e PDF.',
    documents: ['Inscrição estadual e municipal', 'Certidão estadual/distrital', 'Certidão municipal'],
    certificateTypes: ['ESTADUAL', 'MUNICIPAL'],
    meiNotes:
      'O SICAF dispensa o MEI deste nível. Se um edital pedir certidão estadual ou municipal, apresente à parte (e registre em Obrigações e certidões).',
  },
  5: {
    level: 5,
    title: 'Qualificação técnica',
    summary: 'Registro em entidade de classe e certificações técnicas (atestados), quando o edital exigir.',
    documents: ['Entidade de classe, se houver', 'Certificações e atestados de capacidade técnica'],
    certificateTypes: [],
    meiNotes: 'Para revenda de bens costuma ser dispensável; inclua quando tiver o primeiro atestado.',
  },
  6: {
    level: 6,
    title: 'Qualificação econômico-financeira',
    summary:
      'Balanços patrimoniais. Para licitação pela Lei 14.133 o SICAF orienta balanço, DRE e demais demonstrações dos dois últimos exercícios (art. 69, I).',
    documents: ['Balanço patrimonial e DRE dos dois últimos exercícios', 'Certidão negativa de falência, se o edital pedir'],
    certificateTypes: ['FALENCIA'],
    meiNotes:
      'MEI não é obrigado a escrituração contábil (LC 123), mas o SICAF orienta o balanço pela 14.133. Em dispensa de pequeno valor ou entrega imediata essa documentação pode ser dispensada (art. 70, III): confira no aviso de cada dispensa.',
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
