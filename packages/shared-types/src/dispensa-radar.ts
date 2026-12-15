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

export const DELIVERY_MODES = ['SUPPLIER_SHIPS', 'SELF', 'COURIER', 'PICKUP'] as const;
export type DeliveryMode = (typeof DELIVERY_MODES)[number];

export const DELIVERY_MODE_LABELS: Record<DeliveryMode, string> = {
  SUPPLIER_SHIPS: 'O fornecedor entrega no órgão',
  SELF: 'Eu levo',
  COURIER: 'Uber, moto ou entregador',
  PICKUP: 'O órgão retira',
};

export interface StandardRequirement {
  type: 'CERTIDAO' | 'DOCUMENTO' | 'DECLARACAO';
  description: string;
  certificateType?: 'CND_FEDERAL' | 'FGTS_CRF' | 'CNDT_TRABALHISTA';
}

/**
 * Habilitação que a dispensa eletrônica costuma pedir de um fornecedor de bens. É um ponto de partida:
 * cada aviso pode pedir mais ou menos, e quem confirma é a pessoa, lendo o edital.
 */
export const DISPENSA_STANDARD_REQUIREMENTS: readonly StandardRequirement[] = [
  { type: 'CERTIDAO', description: 'CND federal (Receita/PGFN)', certificateType: 'CND_FEDERAL' },
  { type: 'CERTIDAO', description: 'CRF do FGTS', certificateType: 'FGTS_CRF' },
  { type: 'CERTIDAO', description: 'CNDT (Justiça do Trabalho)', certificateType: 'CNDT_TRABALHISTA' },
  { type: 'DOCUMENTO', description: 'Comprovante de situação no SICAF' },
  { type: 'DOCUMENTO', description: 'CCMEI (documento SIMEI)' },
  { type: 'DECLARACAO', description: 'Declaração de enquadramento como ME/EPP' },
  { type: 'DECLARACAO', description: 'Declaração de inexistência de fato impeditivo' },
  { type: 'DECLARACAO', description: 'Declaração de que não emprega menor (art. 7º, XXXIII, da Constituição)' },
  { type: 'DECLARACAO', description: 'Declaração de cumprimento dos requisitos de habilitação' },
];
