import { buildSupplierInquiryMessage } from './supplier-inquiry';

describe('buildSupplierInquiryMessage', () => {
  const base = {
    supplierName: 'Atacado X',
    companyName: 'Minha Empresa',
    itemDescription: 'Geladeira 300 L',
    quantity: 2,
    unit: 'UN',
    deliveryPlace: 'Piracicaba/SP',
    deadlineDays: 10,
  };

  it('leva produto, quantidade, local, prazo e as perguntas sobre estoque, entrega e pagamento a prazo', () => {
    const text = buildSupplierInquiryMessage(base);
    expect(text).toContain('Geladeira 300 L');
    expect(text).toContain('Quantidade: 2 un');
    expect(text).toContain('Entrega em: Piracicaba/SP');
    expect(text).toContain('até 10 dias');
    expect(text).toContain('faturamento');
  });

  it('omite local e prazo quando não conhecidos', () => {
    const text = buildSupplierInquiryMessage({ ...base, deliveryPlace: null, deadlineDays: null, unit: null });
    expect(text).not.toContain('Entrega em');
    expect(text).not.toContain('Prazo:');
  });
});
