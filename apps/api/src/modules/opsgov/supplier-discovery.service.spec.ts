import { BadGatewayException, NotFoundException } from '@nestjs/common';
import { SupplierDiscoveryService } from './supplier-discovery.service';

function build(results: Array<{ title: string; url: string }> | Error, item: { description: string } | null = { description: 'Refrigerador duplex frost free' }) {
  const prisma = { procurementItem: { findFirst: jest.fn().mockResolvedValue(item) } };
  const camofox = {
    searchWeb: jest.fn(async () => {
      if (results instanceof Error) throw results;
      return results.map((r) => ({ ...r, textContent: null, raw: {} }));
    }),
  };
  return { service: new SupplierDiscoveryService(prisma as never, camofox as never), prisma, camofox };
}

describe('SupplierDiscoveryService', () => {
  it('404 quando o item não é da organização', async () => {
    const { service } = build([], null);
    await expect(service.search('org', 'opp', 'item')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('traduz falha da busca em 502 claro', async () => {
    const { service } = build(new Error('camofox fora'));
    await expect(service.search('org', 'opp', 'item')).rejects.toBeInstanceOf(BadGatewayException);
  });

  it('nunca segue endereço interno nem esquema que não seja http(s)', async () => {
    const { service } = build([
      { title: 'interno', url: 'http://localhost:3000/admin' },
      { title: 'metadata', url: 'http://169.254.169.254/latest' },
      { title: 'arquivo', url: 'file:///etc/passwd' },
      { title: 'porta estranha', url: 'http://8.8.8.8:6379/' },
    ]);
    const r = await service.search('org', 'opp', 'item');
    expect(r.candidates).toEqual([]);
    expect(r.query).toContain('Refrigerador duplex frost free');
  });

  it('marca marketplace e não baixa a página dele', async () => {
    const fetchSpy = jest.spyOn(global, 'fetch');
    const { service } = build([{ title: 'ML', url: 'http://1.1.1.1/produto' }].map((r) => ({ ...r, url: 'https://www.mercadolivre.com.br/x' })));
    jest.spyOn(require('node:dns/promises'), 'lookup').mockResolvedValue([{ address: '8.8.8.8', family: 4 }]);
    const r = await service.search('org', 'opp', 'item');
    expect(r.candidates[0]?.marketplace).toBe(true);
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });
});
