import { DEFAULT_DISPENSA_KEYWORDS, matchedKeywords, normalizeForMatch, radarItemsInRange } from './dispensa-radar';

describe('matchedKeywords', () => {
  it('ignora acento e caixa', () => {
    expect(matchedKeywords('AQUISIÇÃO DE EQUIPAMENTOS DE INFORMÁTICA', ['informatica'])).toEqual(['informatica']);
    expect(normalizeForMatch('Micro-ondas')).toBe('micro ondas');
    expect(matchedKeywords('Forno de micro-ondas', ['micro-ondas'])).toEqual(['micro-ondas']);
  });

  it('casa por início de palavra, não no meio', () => {
    expect(matchedKeywords('Serviço de transcamera', ['camera'])).toEqual([]);
    expect(matchedKeywords('Câmera fotográfica', ['camera'])).toEqual(['camera']);
  });

  it('palavra-chave vazia nunca casa', () => {
    expect(matchedKeywords('qualquer coisa', ['', '  '])).toEqual([]);
  });

  it('a lista padrão acha eletro e informática', () => {
    expect(matchedKeywords('Aquisição de geladeira duplex', DEFAULT_DISPENSA_KEYWORDS)).toContain('geladeira');
    expect(matchedKeywords('Estabilizador de tensão 500VA', DEFAULT_DISPENSA_KEYWORDS)).toContain('estabilizador');
  });
});

describe('radarItemsInRange', () => {
  it('mantém só itens com valor dentro da faixa', () => {
    const items = [
      { description: 'a', estimatedTotalCents: 49_999 },
      { description: 'b', estimatedTotalCents: 50_000 },
      { description: 'c', estimatedTotalCents: 500_000 },
      { description: 'd', estimatedTotalCents: 500_001 },
      { description: 'e', estimatedTotalCents: null },
    ];
    expect(radarItemsInRange(items, { minValueCents: 50_000, maxValueCents: 500_000 }).map((i) => i.description)).toEqual(['b', 'c']);
  });
});
