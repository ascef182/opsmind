import type { Role, SimulationResult } from '@opsmind/shared-types';

// Tipos duplicados localmente de propósito (ver lib/customers/types.ts):
// espelham as views de apps/api/src/modules/opsgov/opsgov.types.ts.

export const OPSGOV_WRITE_ROLES: Role[] = ['OWNER', 'ADMIN', 'MANAGER', 'MEMBER'];

export type NaturezaJuridica = 'MEI' | 'EI' | 'SLU' | 'LTDA';
export type TaxRegime = 'SIMEI' | 'SIMPLES_NACIONAL' | 'LUCRO_PRESUMIDO' | 'LUCRO_REAL';
export type IbsCbsMode = 'DENTRO_DAS' | 'REGULAR' | 'NAO_SE_APLICA';
export type AnexoSimples = 'I' | 'II' | 'III' | 'IV' | 'V' | 'FATOR_R' | 'NAO_DEFINIDO';
export type RevenueGroup = 'TECNOLOGIA' | 'TRADUCAO_LEGENDAGEM' | 'OUTROS';

export const NATUREZA_LABELS: Record<NaturezaJuridica, string> = {
  MEI: 'MEI',
  EI: 'Empresário individual',
  SLU: 'Sociedade limitada unipessoal',
  LTDA: 'Sociedade limitada',
};
export const REGIME_LABELS: Record<TaxRegime, string> = {
  SIMEI: 'SIMEI',
  SIMPLES_NACIONAL: 'Simples Nacional',
  LUCRO_PRESUMIDO: 'Lucro Presumido',
  LUCRO_REAL: 'Lucro Real',
};
export const IBS_CBS_LABELS: Record<IbsCbsMode, string> = {
  DENTRO_DAS: 'Dentro do DAS',
  REGULAR: 'Regime regular',
  NAO_SE_APLICA: 'Não se aplica',
};
export const ANEXO_LABELS: Record<AnexoSimples, string> = {
  I: 'Anexo I',
  II: 'Anexo II',
  III: 'Anexo III',
  IV: 'Anexo IV',
  V: 'Anexo V',
  FATOR_R: 'Fator R (III ou V)',
  NAO_DEFINIDO: 'Não definido',
};
export const REVENUE_GROUP_LABELS: Record<RevenueGroup, string> = {
  TECNOLOGIA: 'Tecnologia',
  TRADUCAO_LEGENDAGEM: 'Tradução e legendagem',
  OUTROS: 'Outros',
};

interface Period {
  id: string;
  validFrom: string;
  validTo: string | null;
  notes: string | null;
  documentId: string | null;
  actorType: string;
  actorId: string | null;
  createdAt: string;
}

export interface RegistrationPeriod extends Period {
  naturezaJuridica: NaturezaJuridica;
  cnpj: string;
}

export interface TaxRegimePeriod extends Period {
  regime: TaxRegime;
  ibsCbsMode: IbsCbsMode;
}

export interface CompanyActivity extends Period {
  cnae: string;
  description: string;
  isPrimary: boolean;
  anexoSimples: AnexoSimples;
  revenueGroup: RevenueGroup;
}

export interface CompanyProfile {
  razaoSocial: string;
  nomeFantasia: string | null;
  cnpj: string | null;
  enderecoFiscal: string | null;
  municipio: string | null;
  uf: string | null;
  inscricaoMunicipal: string | null;
  inscricaoEstadual: string | null;
  updatedAt: string;
}

export interface CompanyOverview {
  profile: CompanyProfile | null;
  registrationPeriods: RegistrationPeriod[];
  taxRegimePeriods: TaxRegimePeriod[];
  activities: CompanyActivity[];
}

export interface UpsertProfileInput {
  razaoSocial: string;
  nomeFantasia?: string;
  enderecoFiscal?: string;
  municipio?: string;
  uf?: string;
  inscricaoMunicipal?: string;
  inscricaoEstadual?: string;
}

interface PeriodInput {
  validFrom: string;
  notes?: string;
  documentId?: string;
}

export interface ChangeRegistrationInput extends PeriodInput {
  naturezaJuridica: NaturezaJuridica;
  cnpj: string;
}

export interface ChangeRegimeInput extends PeriodInput {
  regime: TaxRegime;
  ibsCbsMode: IbsCbsMode;
}

export interface AddActivityInput extends PeriodInput {
  cnae: string;
  description: string;
  isPrimary?: boolean;
  anexoSimples?: AnexoSimples;
  revenueGroup?: RevenueGroup;
}

export interface ChangeActivityInput extends PeriodInput {
  description?: string;
  isPrimary?: boolean;
  anexoSimples?: AnexoSimples;
  revenueGroup?: RevenueGroup;
}

export function formatCnpj(digits: string | null): string {
  if (!digits || digits.length !== 14) return digits ?? '—';
  return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5, 8)}/${digits.slice(8, 12)}-${digits.slice(12)}`;
}

// ── Fase 2: receita por atividade ──────────────────────────────────────────
export const OPSGOV_FINANCE_ROLES: Role[] = ['OWNER', 'ADMIN', 'MANAGER'];

export type RevenueBasis = 'COMPETENCIA' | 'CAIXA';
export const REVENUE_BASIS_LABELS: Record<RevenueBasis, string> = {
  COMPETENCIA: 'Competência (emissão)',
  CAIXA: 'Caixa (recebimento)',
};

export interface UnclassifiedEntry {
  id: string;
  description: string;
  customerName: string | null;
  amountCents: number;
  status: string;
  issueDate: string;
}

export interface RevenueLine {
  monthsCents: number[];
  totalCents: number;
}

export interface RevenueByActivity {
  basis: RevenueBasis;
  months: string[];
  rows: Array<RevenueLine & { cnae: string; description: string; revenueGroup: RevenueGroup }>;
  groups: Array<RevenueLine & { revenueGroup: RevenueGroup }>;
  unclassified: RevenueLine;
  totals: RevenueLine;
}

export type Rbt12Method = 'TWELVE_MONTHS' | 'START_MONTH' | 'START_AVERAGE';
export const RBT12_METHOD_LABELS: Record<Rbt12Method, string> = {
  TWELVE_MONTHS: 'Soma dos 12 meses anteriores',
  START_MONTH: 'Início de atividade: receita do mês × 12',
  START_AVERAGE: 'Início de atividade: média dos meses anteriores × 12',
};

export interface Rbt12 {
  month: string;
  rbt12Cents: number;
  method: Rbt12Method;
  monthsConsidered: string[];
  basis: RevenueBasis;
  activityStartMonth: string | null;
}

// ── Fase 3: simulador do Simples ───────────────────────────────────────────
// O resultado vem da função pura `simulate` de @opsmind/shared-types (a mesma
// que a API usa); aqui só o envelope do cenário real.

export interface RealSimulation {
  rbt12: Rbt12;
  regimeVigente: TaxRegimePeriod | null;
  simulation: SimulationResult | null;
}

// ── Fase 4: obrigações e certidões ─────────────────────────────────────────
export type ComplianceObligationType = 'DAS' | 'DASN_SIMEI' | 'DEFIS' | 'TAXA_MUNICIPAL' | 'CERTIFICADO_DIGITAL' | 'OUTRA';
export type ObligationRecurrence = 'MONTHLY' | 'YEARLY' | 'ONCE';
export type ObligationStatus = 'PENDENTE' | 'CUMPRIDA' | 'DISPENSADA';
export type CertificateType = 'CND_FEDERAL' | 'ESTADUAL' | 'MUNICIPAL' | 'FGTS_CRF' | 'CNDT_TRABALHISTA' | 'FALENCIA';
export type CertificateStatus = 'VALIDA' | 'VENCENDO' | 'VENCIDA';

export const OBLIGATION_TYPE_LABELS: Record<ComplianceObligationType, string> = {
  DAS: 'DAS',
  DASN_SIMEI: 'DASN-SIMEI',
  DEFIS: 'DEFIS',
  TAXA_MUNICIPAL: 'Taxa municipal',
  CERTIFICADO_DIGITAL: 'Certificado digital',
  OUTRA: 'Outra',
};
export const RECURRENCE_LABELS: Record<ObligationRecurrence, string> = {
  MONTHLY: 'Mensal',
  YEARLY: 'Anual',
  ONCE: 'Data única',
};
export const OBLIGATION_STATUS_LABELS: Record<ObligationStatus, string> = {
  PENDENTE: 'Pendente',
  CUMPRIDA: 'Cumprida',
  DISPENSADA: 'Dispensada',
};
export const CERTIFICATE_TYPE_LABELS: Record<CertificateType, string> = {
  CND_FEDERAL: 'CND Federal (Receita/PGFN)',
  ESTADUAL: 'Certidão estadual',
  MUNICIPAL: 'Certidão municipal',
  FGTS_CRF: 'CRF do FGTS',
  CNDT_TRABALHISTA: 'CNDT (trabalhista)',
  FALENCIA: 'Certidão de falência',
};
export const CERTIFICATE_STATUS_LABELS: Record<CertificateStatus, string> = {
  VALIDA: 'Válida',
  VENCENDO: 'Vencendo',
  VENCIDA: 'Vencida',
};

export interface Obligation {
  id: string;
  type: ComplianceObligationType;
  title: string;
  recurrence: ObligationRecurrence;
  dueDay: number | null;
  dueMonth: number | null;
  nextDueDate: string;
  daysUntilDue: number;
  status: ObligationStatus;
  notes: string | null;
  lastCompletion: { dueDate: string; completedOn: string; documentId: string | null } | null;
}

export interface Certificate {
  id: string;
  type: CertificateType;
  issuer: string | null;
  code: string | null;
  issuedOn: string;
  validUntil: string;
  daysUntilExpiry: number;
  status: CertificateStatus;
  isCurrent: boolean;
  notes: string | null;
  documentId: string | null;
}

export interface CreateObligationInput {
  type: ComplianceObligationType;
  title: string;
  recurrence: ObligationRecurrence;
  dueDay?: number;
  dueMonth?: number;
  firstDueDate?: string;
  notes?: string;
}

export interface CreateCertificateInput {
  type: CertificateType;
  issuer?: string;
  code?: string;
  issuedOn: string;
  validUntil: string;
  notes?: string;
  documentId?: string;
}

// ── Fase 5: espaço do contador ─────────────────────────────────────────────
export type AccountingScenario = 'A_TRANSFORMAR' | 'B_NOVO_CNPJ';
export type AccountingDecisionStatus = 'PENDENTE' | 'EM_ANALISE' | 'DECIDIDO';

export const SCENARIO_LABELS: Record<AccountingScenario, string> = {
  A_TRANSFORMAR: 'A · transformar o CNPJ do MEI',
  B_NOVO_CNPJ: 'B · CNPJ novo',
};
export const DECISION_STATUS_LABELS: Record<AccountingDecisionStatus, string> = {
  PENDENTE: 'Pendentes',
  EM_ANALISE: 'Em análise',
  DECIDIDO: 'Decididas',
};

export interface AccountingProposal {
  id: string;
  firm: string;
  contactName: string | null;
  scenario: AccountingScenario;
  setupCents: number;
  monthlyFeeCents: number;
  annualCents: number;
  includes: string[];
  notes: string | null;
  documentId: string | null;
  createdAt: string;
}

export interface ProposalInput {
  firm: string;
  contactName?: string;
  scenario: AccountingScenario;
  setupCents: number;
  monthlyFeeCents: number;
  annualCents?: number;
  includes?: string[];
  notes?: string;
  documentId?: string;
}

export interface DecisionAnswer {
  text: string;
  author: string;
  authorUserId: string | null;
  at: string;
}

export interface AccountingDecision {
  id: string;
  seedKey: string | null;
  topic: string;
  question: string;
  answers: DecisionAnswer[];
  finalDecision: string | null;
  decidedAt: string | null;
  status: AccountingDecisionStatus;
  updatedAt: string;
}

// ── Fase 6: licitações ─────────────────────────────────────────────────────
export type ProcurementStatus = 'RADAR' | 'ANALISE' | 'PROPOSTA' | 'DISPUTA' | 'GANHA' | 'PERDIDA' | 'DESCARTADA';
export type ProcurementModality =
  | 'PREGAO_ELETRONICO'
  | 'PREGAO_PRESENCIAL'
  | 'CONCORRENCIA'
  | 'DISPENSA'
  | 'INEXIGIBILIDADE'
  | 'CREDENCIAMENTO'
  | 'OUTRA';
export type ProcurementRequirementType = 'DOCUMENTO' | 'CERTIDAO' | 'ATESTADO' | 'CNAE' | 'DECLARACAO';
export type ProcurementRequirementSource = 'MANUAL' | 'AI_SUGGESTION_CONFIRMED';

export const PROCUREMENT_STATUS_LABELS: Record<ProcurementStatus, string> = {
  RADAR: 'No radar',
  ANALISE: 'Em análise',
  PROPOSTA: 'Proposta',
  DISPUTA: 'Em disputa',
  GANHA: 'Ganha',
  PERDIDA: 'Perdida',
  DESCARTADA: 'Descartada',
};
export const PROCUREMENT_MODALITY_LABELS: Record<ProcurementModality, string> = {
  PREGAO_ELETRONICO: 'Pregão eletrônico',
  PREGAO_PRESENCIAL: 'Pregão presencial',
  CONCORRENCIA: 'Concorrência',
  DISPENSA: 'Dispensa',
  INEXIGIBILIDADE: 'Inexigibilidade',
  CREDENCIAMENTO: 'Credenciamento',
  OUTRA: 'Outra',
};
export const REQUIREMENT_TYPE_LABELS: Record<ProcurementRequirementType, string> = {
  CERTIDAO: 'Certidão',
  CNAE: 'CNAE',
  ATESTADO: 'Atestado técnico',
  DOCUMENTO: 'Documento',
  DECLARACAO: 'Declaração',
};
/** Encerrar sem vitória exige motivo (a API também cobra). */
export const STATUSES_REQUIRING_REASON: ProcurementStatus[] = ['PERDIDA', 'DESCARTADA'];
/** Converter em cliente + contrato segue o papel de escrita do Financeiro. */
export const OPSGOV_CONVERT_ROLES: Role[] = ['OWNER', 'ADMIN'];

export interface ReadinessSummary {
  score: number;
  metCount: number;
  total: number;
  blockerCount: number;
  ready: boolean;
}

export interface OpportunitySummary {
  id: string;
  agency: string;
  agencyCode: string | null;
  processNumber: string | null;
  modality: ProcurementModality;
  object: string;
  sessionDate: string | null;
  proposalDeadline: string | null;
  estimatedValueCents: number | null;
  source: string | null;
  proposalClosesAt: string | null;
  status: ProcurementStatus;
  statusChangedAt: string;
  converted: boolean;
  readiness: ReadinessSummary;
}

export interface ProcurementItem {
  id: string;
  number: number;
  description: string;
  quantity: number;
  unit: string | null;
  estimatedUnitCents: number | null;
  estimatedTotalCents: number | null;
  isMaterial: boolean | null;
  meEppOnly: boolean;
}

export interface DispensaRadarSettings {
  enabled: boolean;
  ufs: string[];
  keywords: string[];
  usingDefaultKeywords: boolean;
  minValueCents: number;
  maxValueCents: number;
  minMarginBps: number;
  cashCents: number;
  creditCents: number;
  lastScanAt: string | null;
}

export type DispensaRadarSettingsInput = Partial<Omit<DispensaRadarSettings, 'usingDefaultKeywords' | 'lastScanAt'>>;

export interface DispensaQuoteInput {
  quantity: number;
  bidUnitPriceCents: number;
  supplierUnitCostCents: number;
  freightCents: number;
  otherCostsCents?: number;
  cardFeeBps?: number;
  supplierPaymentTermDays: number;
  expectedGovernmentPaymentDays?: number;
}

export type DispensaRejectionReason =
  | 'MARGEM_ABAIXO_DO_MINIMO'
  | 'CUSTO_ACIMA_DO_CAIXA'
  | 'VALOR_FORA_DA_FAIXA';

export const DISPENSA_REASON_LABELS: Record<DispensaRejectionReason, string> = {
  MARGEM_ABAIXO_DO_MINIMO: 'Margem abaixo do mínimo',
  CUSTO_ACIMA_DO_CAIXA: 'Custo maior que caixa + cartão',
  VALOR_FORA_DA_FAIXA: 'Valor fora da faixa do radar',
};

export interface DispensaMarginResult {
  revenueCents: number;
  totalCostCents: number;
  profitCents: number;
  marginBps: number;
  minBidUnitPriceCents: number;
  cashGapDays: number;
  viable: boolean;
  reasons: DispensaRejectionReason[];
  uncoveredCash: boolean;
}

export interface Requirement {
  id: string;
  type: ProcurementRequirementType;
  description: string;
  certificateType: CertificateType | null;
  requiredCnae: string | null;
  technicalCertificate: { id: string; issuer: string } | null;
  manuallyMet: boolean;
  documentId: string | null;
  source: ProcurementRequirementSource;
  notes: string | null;
  met: boolean;
  reason: string;
}

export interface OpportunityDetail extends Omit<OpportunitySummary, 'readiness'> {
  editalUrl: string | null;
  editalDocumentId: string | null;
  notes: string | null;
  customerId: string | null;
  contractId: string | null;
  convertedAt: string | null;
  nextStatuses: ProcurementStatus[];
  requirements: Requirement[];
  items: ProcurementItem[];
  delivery: DeliveryPlan;
  readiness: {
    referenceDate: string;
    metCount: number;
    total: number;
    score: number;
    blockers: string[];
    ready: boolean;
  };
  statusChanges: Array<{
    id: string;
    fromStatus: ProcurementStatus | null;
    toStatus: ProcurementStatus;
    reason: string | null;
    actorId: string | null;
    createdAt: string;
  }>;
}

export interface OpportunityInput {
  agency: string;
  agencyCode?: string;
  processNumber?: string;
  modality: ProcurementModality;
  object: string;
  editalUrl?: string;
  sessionDate?: string;
  proposalDeadline?: string;
  estimatedValueCents?: number;
  editalDocumentId?: string;
  notes?: string;
}

export type OpportunityPatch = { [K in keyof OpportunityInput]?: OpportunityInput[K] | null };

export interface RequirementInput {
  type: ProcurementRequirementType;
  description: string;
  certificateType?: CertificateType;
  requiredCnae?: string;
  technicalCertificateId?: string;
  notes?: string;
}

export interface RequirementPatch {
  description?: string;
  technicalCertificateId?: string | null;
  manuallyMet?: boolean;
  documentId?: string | null;
}

export interface ConvertInput {
  customerId?: string;
  title?: string;
  billing: 'ONE_TIME' | 'MONTHLY';
  valueCents: number;
  startDate: string;
  endDate?: string;
  generateBilling?: boolean;
}

export interface TechnicalCertificate {
  id: string;
  issuer: string;
  object: string;
  periodStart: string;
  periodEnd: string | null;
  valueCents: number | null;
  companyActivity: { id: string; cnae: string; description: string; revenueGroup: RevenueGroup } | null;
  customer: { id: string; name: string } | null;
  contractId: string | null;
  documentId: string | null;
  notes: string | null;
  createdAt: string;
}

export interface TechnicalCertificateInput {
  issuer: string;
  object: string;
  periodStart: string;
  periodEnd?: string;
  valueCents?: number;
  companyActivityId?: string;
  customerId?: string;
  documentId?: string;
  notes?: string;
}

export interface ProcurementOverview {
  today: string;
  issues: Array<{ severity: 'BLOCKER' | 'WARNING'; message: string }>;
  certificates: Certificate[];
  activeActivities: CompanyActivity[];
  technicalCertificatesByGroup: Array<{ revenueGroup: RevenueGroup | null; count: number; totalValueCents: number }>;
  openOpportunities: OpportunitySummary[];
}

export type SicafLevelStatus = 'NAO_INICIADO' | 'EM_ANDAMENTO' | 'VALIDADO';

export const SICAF_STATUS_LABELS: Record<SicafLevelStatus, string> = {
  NAO_INICIADO: 'Não iniciado',
  EM_ANDAMENTO: 'Em andamento',
  VALIDADO: 'Validado',
};

export interface SicafLevelView {
  level: number;
  title: string;
  summary: string;
  documents: string[];
  certificateTypes: CertificateType[];
  meiNotes: string | null;
  status: SicafLevelStatus;
  validUntil: string | null;
  notes: string | null;
}

export interface SicafProfile {
  supplyKind: 'MATERIAL' | 'SERVICO' | 'AMBOS';
  supplyLines: string[];
  cep: string | null;
  contactName: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  legalRepName: string | null;
  legalRepCpf: string | null;
  registrantName: string | null;
  registrantCpf: string | null;
  registrantEmail: string | null;
  bankName: string | null;
  bankAgency: string | null;
  bankAccount: string | null;
  updatedAt: string | null;
}

export type SicafProfileInput = Partial<Omit<SicafProfile, 'updatedAt'>>;

export interface Supplier {
  id: string;
  name: string;
  cnpj: string | null;
  email: string | null;
  phone: string | null;
  website: string | null;
  paymentTermDays: number;
  notes: string | null;
}

export interface SupplierCandidate {
  title: string;
  url: string;
  host: string;
  marketplace: boolean;
  contacts: { emails: string[]; phones: string[]; whatsapps: string[]; cnpjs: string[] };
}

export interface SupplierSearchResult {
  query: string;
  candidates: SupplierCandidate[];
}

export interface SupplierQuote {
  id: string;
  supplier: { id: string; name: string };
  unitCostCents: number;
  freightCents: number;
  deliveryCostCents: number | null;
  paymentTermDays: number;
  validUntil: string | null;
  url: string | null;
  notes: string | null;
  createdAt: string;
  evaluation: DispensaMarginResult | null;
}

export interface SupplierQuoteInput {
  supplierId: string;
  unitCostCents: number;
  freightCents?: number;
  paymentTermDays: number;
  validUntil?: string | null;
  url?: string | null;
}

export type FulfillmentStage = 'EMPENHO' | 'PEDIDO_FORNECEDOR' | 'ENTREGA' | 'NOTA_FISCAL' | 'ATESTE' | 'PAGO';

export interface FulfillmentView {
  events: Array<{
    id: string;
    stage: FulfillmentStage;
    occurredOn: string;
    dueDate: string | null;
    documentNumber: string | null;
    amountCents: number | null;
    notes: string | null;
  }>;
  nextStage: FulfillmentStage | null;
  alerts: Array<{ severity: 'ATRASADO' | 'ATENCAO'; message: string }>;
}

export interface FulfillmentInput {
  stage: FulfillmentStage;
  occurredOn: string;
  dueDate?: string | null;
  documentNumber?: string | null;
  amountCents?: number | null;
  notes?: string | null;
}

export type DeliveryMode = 'SUPPLIER_SHIPS' | 'SELF' | 'COURIER' | 'PICKUP';

export interface DeliveryPlan {
  address: string | null;
  deadlineDays: number | null;
  mode: DeliveryMode | null;
  costCents: number | null;
  notes: string | null;
}

export interface PncpDocument {
  title: string;
  kind: string;
  url: string;
  publishedAt: string | null;
}

export type SupplierInquiryStatus = 'A_CONTATAR' | 'CONTATADO' | 'CONFIRMOU' | 'RECUSOU' | 'SEM_RESPOSTA';

export interface SupplierInquiry {
  id: string;
  supplier: { id: string; name: string; phone: string | null; email: string | null };
  status: SupplierInquiryStatus;
  hasProduct: boolean | null;
  canDeliver: boolean | null;
  paymentTermDays: number | null;
  contactedAt: string | null;
  repliedAt: string | null;
  notes: string | null;
}

export interface SupplierInquiryInput {
  status: SupplierInquiryStatus;
  hasProduct?: boolean | null;
  canDeliver?: boolean | null;
  paymentTermDays?: number | null;
  notes?: string | null;
}

export interface EditalTriage {
  verdict: 'DA_PARA' | 'COM_RESSALVAS' | 'DIFICIL';
  concerns: string[];
  positives: string[];
  findings: Array<{ label: string; value: string; evidence: string | null }>;
  requiredCertificates: string[];
  deliveryDays: number | null;
  paymentDays: number | null;
  documentsRead: string[];
  truncated: boolean;
}

export interface EditalReading {
  canApply: 'sim' | 'nao' | 'talvez' | null;
  blockers: string[];
  documentsRead: string[];
  deliveryAddress: string | null;
  deliveryDeadlineDays: number | null;
  paymentDeadlineDays: number | null;
  requiredDocuments: string[];
  notes: string | null;
  evidence: { deliveryAddress: string | null; deliveryDeadlineDays: string | null; paymentDeadlineDays: string | null };
  truncated: boolean;
  costUsd: number;
}
