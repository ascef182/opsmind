import { evaluateDispensaMargin, type DispensaMarginInput } from './dispensa-margin';

function input(over: Partial<DispensaMarginInput> = {}): DispensaMarginInput {
  return {
    quantity: 10,
    bidUnitPriceCents: 20_000,
    supplierUnitCostCents: 12_000,
    freightCents: 5_000,
    otherCostsCents: 0,
    cardFeeBps: 0,
    supplierPaymentTermDays: 30,
    expectedGovernmentPaymentDays: 30,
    policy: { minMarginBps: 1_500, cashCents: 50_000, creditCents: 400_000, minValueCents: 50_000, maxValueCents: 500_000 },
    ...over,
  };
}

describe('evaluateDispensaMargin', () => {
  it('calcula receita, custo, lucro e margem em pontos-base', () => {
    const r = evaluateDispensaMargin(input());
    expect(r.revenueCents).toBe(200_000);
    expect(r.totalCostCents).toBe(125_000);
    expect(r.profitCents).toBe(75_000);
    expect(r.marginBps).toBe(3_750);
    expect(r.viable).toBe(true);
    expect(r.reasons).toEqual([]);
  });

  it('dá o menor lance unitário que ainda mantém a margem mínima', () => {
    const r = evaluateDispensaMargin(input());
    // custo 125.000 / 0,85 = 147.058,8 → 14.706 por unidade (arredonda para cima)
    expect(r.minBidUnitPriceCents).toBe(14_706);
    const atFloor = evaluateDispensaMargin(input({ bidUnitPriceCents: r.minBidUnitPriceCents }));
    expect(atFloor.marginBps).toBeGreaterThanOrEqual(1_500);
  });

  it('inclui a taxa do cartão no custo quando a compra é no cartão', () => {
    const r = evaluateDispensaMargin(input({ cardFeeBps: 300 }));
    // 3% sobre o que vai para o fornecedor (120.000 + 5.000) = 3.750
    expect(r.totalCostCents).toBe(128_750);
  });

  it('reprova margem abaixo da mínima', () => {
    const r = evaluateDispensaMargin(input({ bidUnitPriceCents: 14_000 }));
    expect(r.viable).toBe(false);
    expect(r.reasons).toContain('MARGEM_ABAIXO_DO_MINIMO');
  });

  it('aceita fornecedor que não fatura a prazo se o custo cabe no caixa mais o cartão', () => {
    const r = evaluateDispensaMargin(input({ supplierPaymentTermDays: 0 }));
    expect(r.viable).toBe(true);
    expect(r.cashGapDays).toBe(30);
  });

  it('não exige caixa quando o fornecedor fatura para depois do pagamento do governo', () => {
    const big = { quantity: 100, bidUnitPriceCents: 4_900, supplierUnitCostCents: 4_600, freightCents: 0 };
    expect(evaluateDispensaMargin(input({ ...big, supplierPaymentTermDays: 30 })).reasons).not.toContain('CUSTO_ACIMA_DO_CAIXA');
    expect(evaluateDispensaMargin(input({ ...big, supplierPaymentTermDays: 0 })).reasons).toContain('CUSTO_ACIMA_DO_CAIXA');
  });

  it('reprova custo maior que caixa mais crédito', () => {
    const r = evaluateDispensaMargin(input({ quantity: 100, bidUnitPriceCents: 4_900, supplierUnitCostCents: 4_000, freightCents: 0, supplierPaymentTermDays: 0 }));
    expect(r.totalCostCents).toBe(400_000);
    expect(r.reasons).not.toContain('CUSTO_ACIMA_DO_CAIXA');
    const over = evaluateDispensaMargin(input({ quantity: 100, bidUnitPriceCents: 4_900, supplierUnitCostCents: 4_600, freightCents: 0, supplierPaymentTermDays: 0 }));
    expect(over.reasons).toContain('CUSTO_ACIMA_DO_CAIXA');
  });

  it('aponta os dias que o caixa fica descoberto quando o governo paga depois do fornecedor', () => {
    const r = evaluateDispensaMargin(input({ supplierPaymentTermDays: 28, expectedGovernmentPaymentDays: 45 }));
    expect(r.cashGapDays).toBe(17);
    expect(r.uncoveredCash).toBe(true);
    expect(r.viable).toBe(true);
    expect(evaluateDispensaMargin(input()).cashGapDays).toBe(0);
  });

  it('reprova valor total fora da faixa da política', () => {
    expect(evaluateDispensaMargin(input({ quantity: 1 })).reasons).toContain('VALOR_FORA_DA_FAIXA');
    expect(evaluateDispensaMargin(input({ quantity: 30 })).reasons).toContain('VALOR_FORA_DA_FAIXA');
  });

  it('rejeita entrada inválida', () => {
    expect(() => evaluateDispensaMargin(input({ quantity: 0 }))).toThrow();
    expect(() => evaluateDispensaMargin(input({ bidUnitPriceCents: -1 }))).toThrow();
  });
});
