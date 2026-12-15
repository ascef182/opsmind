import { buildSupplierSearchQuery, extractSupplierContacts } from './supplier-discovery';

describe('buildSupplierSearchQuery', () => {
  it('usa só o começo da descrição e pede venda no atacado', () => {
    const q = buildSupplierSearchQuery(
      'Refrigerador Doméstico capacidade: 441, características adicionais: frost free, cor: branca, tensão 220V, VER TERMO DE REFERÊNCIA',
    );
    expect(q).toBe('Refrigerador Doméstico comprar atacado distribuidor');
  });
});

describe('extractSupplierContacts', () => {
  it('acha e-mail, WhatsApp, telefone e só CNPJ com dígito verificador válido', () => {
    const html = `<a href="https://wa.me/5511987654321">zap</a> vendas@loja.com.br (11) 98765-4321
      CNPJ 11.222.333/0001-81 e 12.345.678/0001-00 <script>x="a@b.png"</script>`;
    const r = extractSupplierContacts(html);
    expect(r.emails).toEqual(['vendas@loja.com.br']);
    expect(r.whatsapps).toEqual(['5511987654321']);
    expect(r.phones).toContain('(11) 98765-4321');
    expect(extractSupplierContacts('id 1342177279 e 9396926208').phones).toEqual([]);
    expect(r.cnpjs).toEqual(['11.222.333/0001-81']);
  });
});
