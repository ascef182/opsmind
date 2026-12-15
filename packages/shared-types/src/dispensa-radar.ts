/**
 * Filtro do radar de dispensas: palavra-chave no objeto ou na descrição do item
 * (sem acento, sem caixa, por início de palavra) e faixa de valor por item.
 */
export interface RadarItem {
  description: string;
  estimatedTotalCents: number | null;
}

/** Ponto de partida para varejo de eletro/informática, apoio administrativo e eventos. */
export const DEFAULT_DISPENSA_KEYWORDS: readonly string[] = [
  'informatica', 'computador', 'notebook', 'monitor', 'teclado', 'mouse', 'impressora', 'toner', 'cartucho',
  'nobreak', 'estabilizador', 'roteador', 'switch', 'hd externo', 'ssd', 'pen drive', 'webcam', 'tablet',
  'smartphone', 'celular', 'eletrodomestico', 'geladeira', 'refrigerador', 'frigobar', 'freezer', 'micro-ondas',
  'microondas', 'fogao eletrico', 'cooktop', 'forno eletrico', 'cafeteira', 'liquidificador', 'aspirador',
  'ventilador', 'climatizador', 'bebedouro', 'purificador', 'televisor', 'televisao', 'smart tv', 'suporte para tv',
  'projetor', 'tela de projecao', 'caixa de som', 'microfone', 'audiovisual', 'camera', 'fone de ouvido',
  'encadernadora', 'plastificadora', 'fragmentadora',
];

export function normalizeForMatch(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function matchedKeywords(text: string, keywords: readonly string[]): string[] {
  const haystack = ` ${normalizeForMatch(text)}`;
  return keywords.filter((k) => {
    const needle = normalizeForMatch(k);
    return needle.length > 0 && haystack.includes(` ${needle}`);
  });
}

export function radarItemsInRange<T extends RadarItem>(
  items: readonly T[],
  range: { minValueCents: number; maxValueCents: number },
): T[] {
  return items.filter(
    (i) =>
      i.estimatedTotalCents !== null &&
      i.estimatedTotalCents >= range.minValueCents &&
      i.estimatedTotalCents <= range.maxValueCents,
  );
}
