/**
 * Triagem de edital por regras (sem IA): lê o texto do aviso/termo de referência e diz se vale a pena
 * abrir o documento inteiro. Só aponta o que o texto afirma, sempre com a frase de origem; o que
 * não achar fica como "não encontrado" (nunca é deduzido). A decisão de ofertar continua humana.
 */
export type EditalVerdict = 'DA_PARA' | 'COM_RESSALVAS' | 'DIFICIL';

export interface EditalFinding {
  label: string;
  value: string;
  evidence: string | null;
}

export interface EditalTriage {
  verdict: EditalVerdict;
  /** Motivos que puxam o veredito para baixo, em linguagem simples. */
  concerns: string[];
  /** Pontos a favor. */
  positives: string[];
  findings: EditalFinding[];
  requiredCertificates: string[];
  deliveryDays: number | null;
  paymentDays: number | null;
}

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

function snippet(original: string, index: number, length: number): string {
  const start = Math.max(0, index - 40);
  return original.slice(start, index + length + 80).replace(/\s+/g, ' ').trim().slice(0, 220);
}

function find(text: string, folded: string, re: RegExp, skip?: RegExp): { match: RegExpExecArray; evidence: string } | null {
  return findAll(text, folded, re, skip)[0] ?? null;
}

function findAll(text: string, folded: string, re: RegExp, skip?: RegExp): Array<{ match: RegExpExecArray; evidence: string }> {
  const global = new RegExp(re.source, 'g');
  const out: Array<{ match: RegExpExecArray; evidence: string }> = [];
  for (let m = global.exec(folded); m; m = global.exec(folded)) {
    if (skip && skip.test(m[0])) continue;
    out.push({ match: m, evidence: snippet(text, m.index, m[0].length) });
  }
  return out;
}

const WORD_NUMBERS: Record<string, number> = { um: 1, dois: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, quinze: 15, vinte: 20, trinta: 30, sessenta: 60 };

function days(raw: string): number | null {
  const d = raw.match(/(\d{1,3})\s*(?:\([^)]*\))?\s*dias/) ?? raw.match(/([a-z]+)\s*(?:\([^)]*\))?\s*dias/);
  if (!d?.[1]) return null;
  const n = /^\d+$/.test(d[1]) ? Number(d[1]) : WORD_NUMBERS[d[1]];
  return n && n > 0 && n <= 365 ? n : null;
}

export function triageEdital(text: string): EditalTriage {
  const f = fold(text);
  const findings: EditalFinding[] = [];
  const concerns: string[] = [];
  const positives: string[] = [];

  const exclusive = find(text, f, /exclusiv\w*[^.]{0,100}(microempresa|me\/epp|me e epp|pequeno porte)|(microempresa|me\/epp|me e epp|pequeno porte)[^.]{0,60}exclusiv/);
  if (exclusive) {
    positives.push('Exclusivo para ME/EPP: o MEI concorre só com empresas do mesmo porte.');
    findings.push({ label: 'Participação', value: 'Exclusiva para ME/EPP', evidence: exclusive.evidence });
  }

  const sicaf = find(text, f, /(habilita\w*|documentos?)[^.]{0,80}(verificad\w*|consultad\w*|comprovad\w*)[^.]{0,60}sicaf|sicaf[^.]{0,80}habilita/);
  if (sicaf) {
    positives.push('A habilitação é conferida no SICAF: o que você já cadastrou lá vale.');
    findings.push({ label: 'Habilitação', value: 'Conferida pelo SICAF', evidence: sicaf.evidence });
  }

  const cert: Array<[string, RegExp]> = [
    ['CND federal (Receita/PGFN)', /(fazenda federal|tributos federais|receita federal|pgfn|divida ativa da uniao)/],
    ['CRF do FGTS', /fgts/],
    ['CNDT (trabalhista)', /(cndt|debitos trabalhistas|justica do trabalho)/],
    ['Certidão estadual', /(fazenda estadual|tributos estaduais|icms)/],
    ['Certidão municipal', /(fazenda municipal|tributos municipais|mobiliario)/],
    ['Certidão de falência/recuperação', /(falencia|recuperacao judicial)/],
    ['Apenados no TCE', /apenados/],
  ];
  const requiredCertificates = cert.filter(([, re]) => re.test(f)).map(([name]) => name);
  if (requiredCertificates.length > 0) findings.push({ label: 'Certidões citadas', value: requiredCertificates.join(', '), evidence: null });
  const outsideSicaf = requiredCertificates.filter((c) => c.startsWith('Certidão estadual') || c.startsWith('Certidão municipal') || c.startsWith('Apenados'));
  if (!sicaf && outsideSicaf.length > 0) concerns.push(`Pede certidões fora do SICAF (${outsideSicaf.join(', ')}): você terá que emitir cada uma.`);

  const technical = find(text, f, /atestado[s]? de capacidade tecnica|qualificacao tecnica/);
  if (technical) {
    concerns.push('Cita atestado de capacidade técnica: confira se o edital exige para este objeto.');
    findings.push({ label: 'Qualificação técnica', value: 'Atestado citado', evidence: technical.evidence });
  }
  const balance = find(text, f, /balanco patrimonial/);
  if (balance) findings.push({ label: 'Qualificação econômica', value: 'Balanço patrimonial citado', evidence: balance.evidence });

  const sample = find(text, f, /(apresentacao|entrega|envio|exigencia)[^.]{0,40}amostra|amostra[^.]{0,60}(devera|sera exigid|solicitad)/);
  let hardStop = false;
  if (sample) {
    concerns.push('Pode exigir amostra: é prazo e custo a mais, e complica quem revende.');
    findings.push({ label: 'Amostra', value: 'Citada', evidence: sample.evidence });
    hardStop = true;
  }

  // O edital cita vários prazos perto de "entrega" (emissão da AF, amostra, produto): vale o maior, que é o do produto.
  const delivery = findAll(text, f, /(entreg\w+|fornecimento)[^.]{0,140}?(\d{1,3}|\b(?:um|dois|tres|quatro|cinco|seis|sete|oito|nove|dez|quinze|vinte|trinta|sessenta)\b)\s*(?:\([^)]*\))?\s*dias\s*(uteis|corridos)?/, /amostra/)
    .map((c) => ({ ...c, n: days(c.match[0]) }))
    .filter((c): c is typeof c & { n: number } => c.n !== null)
    .sort((a, b) => b.n - a.n)[0];
  const deliveryDays = delivery ? delivery.n : null;
  if (deliveryDays !== null && delivery) {
    findings.push({ label: 'Prazo de entrega', value: `${deliveryDays} dias${delivery.match[3] ? ` ${delivery.match[3] === 'uteis' ? 'úteis' : 'corridos'}` : ''}`, evidence: delivery.evidence });
    if (deliveryDays <= 3) {
      concerns.push(`Prazo de entrega de ${deliveryDays} dias: muito curto para quem depende de fornecedor.`);
      hardStop = true;
    } else if (deliveryDays <= 7) concerns.push(`Prazo de entrega de ${deliveryDays} dias é curto: o fornecedor precisa ter estoque.`);
    else positives.push(`Prazo de entrega de ${deliveryDays} dias dá folga para comprar do fornecedor.`);
  }

  const payment = find(text, f, /pagamento[^.]{0,160}?(\d{1,3}|\b(?:dez|quinze|vinte|trinta|sessenta)\b)\s*(?:\([^)]*\))?\s*dias/);
  const paymentDays = payment ? days(payment.match[0]) : null;
  if (paymentDays !== null && payment) {
    findings.push({ label: 'Pagamento do órgão', value: `até ${paymentDays} dias`, evidence: payment.evidence });
    if (paymentDays > 45) concerns.push(`O órgão paga em até ${paymentDays} dias: o fornecedor precisa faturar para depois disso, ou o caixa fica descoberto.`);
    if (paymentDays > 60) hardStop = true;
  }

  const place = find(text, f, /local de entrega[^.]{0,200}|entregar[^.]{0,80}\bna\b[^.]{0,120}/);
  if (place) findings.push({ label: 'Local de entrega', value: snippet(text, place.match.index, place.match[0].length), evidence: null });

  const warranty = find(text, f, /garantia[^.]{0,80}?(\d{1,3})\s*(?:\([^)]*\))?\s*(meses|anos)/);
  if (warranty?.match[1]) {
    const months = Number(warranty.match[1]) * (warranty.match[2] === 'anos' ? 12 : 1);
    findings.push({ label: 'Garantia mínima', value: `${months} meses`, evidence: warranty.evidence });
    if (months > 12) concerns.push(`Garantia de ${months} meses: confirme que o fornecedor cobre.`);
  }

  const penalty = find(text, f, /(\d+(?:,\d+)?)\s*%[^.]{0,80}por dia de atraso|por dia de atraso[^.]{0,60}?(\d+(?:,\d+)?)\s*%/);
  const penaltyPct = penalty ? Number((penalty.match[1] ?? penalty.match[2] ?? '').replace(',', '.')) : NaN;
  if (penalty && Number.isFinite(penaltyPct)) {
    findings.push({ label: 'Multa por atraso', value: `${penaltyPct}% ao dia`, evidence: penalty.evidence });
    if (penaltyPct > 1) concerns.push(`Multa de ${penaltyPct}% ao dia de atraso: um atraso do fornecedor sai caro.`);
  }

  const verdict: EditalVerdict = hardStop ? 'DIFICIL' : concerns.length > 0 ? 'COM_RESSALVAS' : 'DA_PARA';
  return { verdict, concerns, positives, findings, requiredCertificates, deliveryDays, paymentDays };
}
