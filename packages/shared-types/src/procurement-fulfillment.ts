import { addDays, daysBetween } from './compliance-calendar';

// Execução depois de ganhar: do empenho ao dinheiro na conta. Datas 'YYYY-MM-DD'.

export const FULFILLMENT_STAGES = ['EMPENHO', 'PEDIDO_FORNECEDOR', 'ENTREGA', 'NOTA_FISCAL', 'ATESTE', 'PAGO'] as const;
export type FulfillmentStage = (typeof FULFILLMENT_STAGES)[number];

export const FULFILLMENT_STAGE_INFO: Record<FulfillmentStage, { label: string; hint: string; dueDateLabel: string | null }> = {
  EMPENHO: {
    label: 'Empenho recebido',
    hint: 'A nota de empenho é a ordem de compra do órgão. Só compre do fornecedor depois dela.',
    dueDateLabel: 'Prazo de entrega',
  },
  PEDIDO_FORNECEDOR: {
    label: 'Pedido ao fornecedor',
    hint: 'Feche o pedido a prazo, com entrega no endereço do órgão quando der.',
    dueDateLabel: 'Vencimento do fornecedor',
  },
  ENTREGA: { label: 'Entregue', hint: 'Guarde o canhoto assinado ou o termo de recebimento provisório.', dueDateLabel: null },
  NOTA_FISCAL: { label: 'Nota fiscal emitida', hint: 'NF com o número do empenho e os dados bancários na observação.', dueDateLabel: null },
  ATESTE: {
    label: 'Ateste',
    hint: 'O fiscal atesta a nota (recebimento definitivo). A partir daqui conta o prazo de pagamento.',
    dueDateLabel: 'Pagamento previsto',
  },
  PAGO: { label: 'Pago', hint: 'Confira o valor que caiu e as retenções.', dueDateLabel: null },
};

/** Referência de prazo de pagamento depois do ateste (Lei 14.133, art. 141; o edital pode fixar outro). */
export const DEFAULT_PAYMENT_DAYS_AFTER_ATTEST = 30;

export interface FulfillmentEvent {
  stage: FulfillmentStage;
  occurredOn: string;
  dueDate: string | null;
}

export function nextFulfillmentStage(events: readonly FulfillmentEvent[]): FulfillmentStage | null {
  const done = new Set(events.map((e) => e.stage));
  return FULFILLMENT_STAGES.find((s) => !done.has(s)) ?? null;
}

export interface FulfillmentAlert {
  severity: 'ATRASADO' | 'ATENCAO';
  message: string;
}

const br = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;

/** Prazos que vencem ou venceram: entrega ao órgão, pagamento ao fornecedor e pagamento do governo. */
export function fulfillmentAlerts(events: readonly FulfillmentEvent[], today: string, warnDays = 3): FulfillmentAlert[] {
  const by = new Map(events.map((e) => [e.stage, e]));
  const alerts: FulfillmentAlert[] = [];
  const check = (due: string | null | undefined, doneStage: FulfillmentStage, what: string) => {
    if (!due || by.has(doneStage)) return;
    const left = daysBetween(today, due);
    if (left < 0) alerts.push({ severity: 'ATRASADO', message: `${what} venceu em ${br(due)}` });
    else if (left <= warnDays) alerts.push({ severity: 'ATENCAO', message: `${what} vence em ${left} dia(s), ${br(due)}` });
  };
  check(by.get('EMPENHO')?.dueDate, 'ENTREGA', 'Entrega ao órgão');
  check(by.get('PEDIDO_FORNECEDOR')?.dueDate, 'PAGO', 'Pagamento ao fornecedor');
  const attest = by.get('ATESTE');
  if (attest) check(attest.dueDate ?? addDays(attest.occurredOn, DEFAULT_PAYMENT_DAYS_AFTER_ATTEST), 'PAGO', 'Pagamento do órgão');
  return alerts;
}
