/**
 * Conta de uma dispensa eletrônica para um MEI: o DAS é fixo por mês, então não
 * entra por venda; o custo é fornecedor + frete + outros + taxa do cartão sobre o
 * que é pago ao fornecedor. Valores em centavos, percentuais em pontos-base.
 */
export interface DispensaPolicy {
  minMarginBps: number;
  cashCents: number;
  creditCents: number;
  minValueCents: number;
  maxValueCents: number;
}

export interface DispensaMarginInput {
  quantity: number;
  bidUnitPriceCents: number;
  supplierUnitCostCents: number;
  freightCents: number;
  otherCostsCents: number;
  cardFeeBps: number;
  supplierPaymentTermDays: number;
  expectedGovernmentPaymentDays: number;
  policy: DispensaPolicy;
}

export const DISPENSA_REJECTION_REASONS = [
  'MARGEM_ABAIXO_DO_MINIMO',
  'CUSTO_ACIMA_DO_CAIXA',
  'VALOR_FORA_DA_FAIXA',
] as const;
export type DispensaRejectionReason = (typeof DISPENSA_REJECTION_REASONS)[number];

export interface DispensaMarginResult {
  revenueCents: number;
  totalCostCents: number;
  profitCents: number;
  marginBps: number;
  minBidUnitPriceCents: number;
  cashGapDays: number;
  viable: boolean;
  reasons: DispensaRejectionReason[];
  /** O fornecedor é pago antes de o governo pagar: a diferença precisa sair do caixa ou do cartão. */
  uncoveredCash: boolean;
}

function assertNonNegativeInt(name: string, value: number) {
  if (!Number.isInteger(value) || value < 0) throw new Error(`${name} inválido`);
}

export function evaluateDispensaMargin(input: DispensaMarginInput): DispensaMarginResult {
  const { quantity, policy } = input;
  if (!Number.isInteger(quantity) || quantity <= 0) throw new Error('quantity inválido');
  for (const key of [
    'bidUnitPriceCents',
    'supplierUnitCostCents',
    'freightCents',
    'otherCostsCents',
    'cardFeeBps',
    'supplierPaymentTermDays',
    'expectedGovernmentPaymentDays',
  ] as const) {
    assertNonNegativeInt(key, input[key]);
  }
  if (policy.minMarginBps < 0 || policy.minMarginBps >= 10_000) throw new Error('minMarginBps inválido');

  const revenueCents = input.bidUnitPriceCents * quantity;
  const paidToSupplier = input.supplierUnitCostCents * quantity + input.freightCents;
  const cardFeeCents = Math.round((paidToSupplier * input.cardFeeBps) / 10_000);
  const totalCostCents = paidToSupplier + cardFeeCents + input.otherCostsCents;
  const profitCents = revenueCents - totalCostCents;
  const marginBps = revenueCents > 0 ? Math.floor((profitCents * 10_000) / revenueCents) : -10_000;
  const minBidUnitPriceCents = Math.ceil((totalCostCents * 10_000) / ((10_000 - policy.minMarginBps) * quantity));
  const cashGapDays = Math.max(0, input.expectedGovernmentPaymentDays - input.supplierPaymentTermDays);

  const reasons: DispensaRejectionReason[] = [];
  if (marginBps < policy.minMarginBps) reasons.push('MARGEM_ABAIXO_DO_MINIMO');
  // Só precisa de dinheiro na mão quando o fornecedor é pago antes do governo pagar.
  // Fornecedor que fatura para depois (boleto no vencimento) não consome caixa nem cartão.
  if (cashGapDays > 0 && totalCostCents > policy.cashCents + policy.creditCents) reasons.push('CUSTO_ACIMA_DO_CAIXA');
  if (revenueCents < policy.minValueCents || revenueCents > policy.maxValueCents) reasons.push('VALOR_FORA_DA_FAIXA');

  return {
    revenueCents,
    totalCostCents,
    profitCents,
    marginBps,
    minBidUnitPriceCents,
    cashGapDays,
    viable: reasons.length === 0,
    reasons,
    uncoveredCash: cashGapDays > 0,
  };
}
