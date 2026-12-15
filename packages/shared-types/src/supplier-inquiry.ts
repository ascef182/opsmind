export const SUPPLIER_INQUIRY_STATUSES = ['A_CONTATAR', 'CONTATADO', 'CONFIRMOU', 'RECUSOU', 'SEM_RESPOSTA'] as const;
export type SupplierInquiryStatus = (typeof SUPPLIER_INQUIRY_STATUSES)[number];

export const SUPPLIER_INQUIRY_STATUS_LABELS: Record<SupplierInquiryStatus, string> = {
  A_CONTATAR: 'A contatar',
  CONTATADO: 'Contatado, aguardando',
  CONFIRMOU: 'Confirmou',
  RECUSOU: 'Recusou',
  SEM_RESPOSTA: 'Sem resposta',
};

export interface SupplierInquiryMessageInput {
  supplierName: string;
  companyName: string;
  itemDescription: string;
  quantity: number;
  unit: string | null;
  deliveryPlace: string | null;
  deadlineDays: number | null;
}

/**
 * Rascunho de mensagem para o fornecedor. Fica só com o que o fornecedor precisa para responder:
 * produto, quantidade, onde entregar e as três perguntas. Nunca inclui CNPJ, CPF ou preço-alvo
 * (revelar o valor do órgão enfraquece a negociação). Quem envia é sempre uma pessoa.
 */
export function buildSupplierInquiryMessage(input: SupplierInquiryMessageInput): string {
  const qty = Number.isInteger(input.quantity) ? String(input.quantity) : input.quantity.toLocaleString('pt-BR');
  const unit = input.unit ? ` ${input.unit.toLowerCase()}` : '';
  const lines = [
    `Olá, tudo bem? Aqui é da ${input.companyName}. Estou montando uma proposta para fornecimento ao governo e queria confirmar com vocês:`,
    '',
    `Item: ${input.itemDescription.trim()}`,
    `Quantidade: ${qty}${unit}`,
  ];
  if (input.deliveryPlace) lines.push(`Entrega em: ${input.deliveryPlace}`);
  if (input.deadlineDays !== null) lines.push(`Prazo: até ${input.deadlineDays} dias após o pedido`);
  lines.push(
    '',
    '1. Vocês têm esse produto (ou equivalente) em estoque?',
    '2. Conseguem entregar no local acima? Qual o prazo e o valor do frete?',
    '3. Qual o preço unitário e a condição de pagamento? Preciso de faturamento (boleto a prazo, 28 dias ou mais), porque o órgão paga só depois do ateste.',
    '4. Emitem nota fiscal? A venda sai no CNPJ da nossa empresa, e a entrega pode ser direto no endereço do órgão (a nota segue com a mercadoria).',
    '',
    'Obrigada!',
  );
  return lines.join('\n');
}
