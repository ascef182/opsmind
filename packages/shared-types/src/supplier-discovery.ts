/**
 * Descoberta de fornecedor na web: monta a busca a partir da descrição do item do edital e extrai
 * contato público de uma página de loja. Funções puras; a busca e o download ficam na API.
 */

const NOISE = /\b(VER TERMO DE REFER[ÊE]NCIA|CONFORME (O )?(EDITAL|TERMO)|CARACTER[ÍI]STICAS ADICIONAIS|EXCLUSIVO ME\/EPP)\b[:;,.\s]*/gi;

/**
 * Descrições de edital são "Produto campo: valor, campo: valor". O nome do produto é o que vem antes do
 * primeiro "campo:" (menos a palavra que é o nome do campo); sem esse padrão, usa as primeiras palavras.
 */
export function buildSupplierSearchQuery(description: string): string {
  const cleaned = description.replace(NOISE, ' ').replace(/\s+/g, ' ').trim();
  const colon = cleaned.indexOf(':');
  let words = (colon > 0 ? cleaned.slice(0, colon) : cleaned).split(' ').filter(Boolean);
  if (colon > 0 && words.length > 1) words = words.slice(0, -1);
  while (words.length > 1 && /^(tipo|modelo|material|capacidade)$/i.test(words[words.length - 1] ?? '')) words.pop();
  const name = words.slice(0, 6).join(' ');
  return `${name} comprar atacado distribuidor`;
}

export interface ExtractedSupplierContacts {
  emails: string[];
  phones: string[];
  whatsapps: string[];
  cnpjs: string[];
}

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g;
const WHATSAPP = /(?:wa\.me\/|api\.whatsapp\.com\/send\?phone=|whatsapp:\/\/send\?phone=)\+?(\d{10,13})/gi;
const PHONE = /\(?\b\d{2}\)[\s.-]?9?\d{4}[\s.-]?\d{4}\b|\b\d{2}[\s.-]9?\d{4}[\s.-]\d{4}\b/g;
const CNPJ = /\b\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}\b/g;
const IGNORED_EMAIL_DOMAINS = /(sentry|wixpress|example|schema|w3\.org|suaempresa|seuemail|seudominio|\.png|\.jpg|\.webp|\.svg)/i;

function uniq(list: string[], max: number): string[] {
  return [...new Set(list)].slice(0, max);
}

function validCnpj(raw: string): boolean {
  const d = raw.replace(/\D/g, '');
  if (d.length !== 14 || /^(\d)\1+$/.test(d)) return false;
  const calc = (len: number) => {
    let sum = 0;
    let pos = len - 7;
    for (let i = len; i >= 1; i--) {
      sum += Number(d[len - i]) * pos--;
      if (pos < 2) pos = 9;
    }
    const r = sum % 11;
    return r < 2 ? 0 : 11 - r;
  };
  return calc(12) === Number(d[12]) && calc(13) === Number(d[13]);
}

export function extractSupplierContacts(html: string): ExtractedSupplierContacts {
  const text = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ');
  const emails = (text.match(EMAIL) ?? []).map((e) => e.toLowerCase()).filter((e) => !IGNORED_EMAIL_DOMAINS.test(e));
  const whatsapps = [...text.matchAll(WHATSAPP)].map((m) => m[1] ?? '').filter(Boolean);
  const phones = (text.replace(/<[^>]+>/g, ' ').match(PHONE) ?? []).map((p) => p.replace(/\s+/g, ' ').trim());
  const cnpjs = (text.match(CNPJ) ?? []).filter(validCnpj);
  return { emails: uniq(emails, 3), phones: uniq(phones, 3), whatsapps: uniq(whatsapps, 2), cnpjs: uniq(cnpjs, 2) };
}
