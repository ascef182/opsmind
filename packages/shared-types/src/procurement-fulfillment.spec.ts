import { fulfillmentAlerts, nextFulfillmentStage } from './procurement-fulfillment';

describe('nextFulfillmentStage', () => {
  it('segue a ordem e termina em null', () => {
    expect(nextFulfillmentStage([])).toBe('EMPENHO');
    expect(nextFulfillmentStage([{ stage: 'EMPENHO', occurredOn: '2026-12-16', dueDate: null }])).toBe('PEDIDO_FORNECEDOR');
    const all = (['EMPENHO', 'PEDIDO_FORNECEDOR', 'ENTREGA', 'NOTA_FISCAL', 'ATESTE', 'PAGO'] as const).map((stage) => ({
      stage,
      occurredOn: '2026-12-16',
      dueDate: null,
    }));
    expect(nextFulfillmentStage(all)).toBeNull();
  });
});

describe('fulfillmentAlerts', () => {
  const empenho = { stage: 'EMPENHO' as const, occurredOn: '2026-12-16', dueDate: '2026-12-26' };
  const pedido = { stage: 'PEDIDO_FORNECEDOR' as const, occurredOn: '2026-12-17', dueDate: '2027-01-14' };

  it('avisa entrega perto do prazo e acusa atraso depois dele', () => {
    expect(fulfillmentAlerts([empenho], '2026-12-24')).toEqual([{ severity: 'ATENCAO', message: 'Entrega ao órgão vence em 2 dia(s), 26/12/2026' }]);
    expect(fulfillmentAlerts([empenho], '2026-12-27')[0]?.severity).toBe('ATRASADO');
  });

  it('entrega feita some o alerta de entrega; o fornecedor continua a pagar até PAGO', () => {
    const entrega = { stage: 'ENTREGA' as const, occurredOn: '2026-12-22', dueDate: null };
    expect(fulfillmentAlerts([empenho, pedido, entrega], '2027-01-13')).toEqual([
      { severity: 'ATENCAO', message: 'Pagamento ao fornecedor vence em 1 dia(s), 14/01/2027' },
    ]);
  });

  it('sem data de pagamento no ateste usa 30 dias como referência', () => {
    const ateste = { stage: 'ATESTE' as const, occurredOn: '2027-01-05', dueDate: null };
    expect(fulfillmentAlerts([ateste], '2027-02-05')).toEqual([{ severity: 'ATRASADO', message: 'Pagamento do órgão venceu em 04/02/2027' }]);
  });
});
