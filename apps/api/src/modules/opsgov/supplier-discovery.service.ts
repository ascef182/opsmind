import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { BadGatewayException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { CAMOFOX_GATEWAY, type CamofoxGateway } from '@opsmind/integrations';
import { buildSupplierSearchQuery, extractSupplierContacts, type ExtractedSupplierContacts } from '@opsmind/shared-types';
import { PrismaService } from '../../infrastructure/database/prisma.service';

export interface SupplierCandidate {
  title: string;
  url: string;
  host: string;
  /** Marketplace/varejo grande: serve de referência de preço, raramente fatura a prazo para CNPJ. */
  marketplace: boolean;
  contacts: ExtractedSupplierContacts;
}

export interface SupplierSearchResult {
  query: string;
  candidates: SupplierCandidate[];
}

const MARKETPLACES = /(mercadolivre|amazon|magazineluiza|americanas|casasbahia|pontofrio|extra\.com|shopee|aliexpress|kabum|olx)\./i;
const SEARCH_ENGINES = /(^|\.)(google|bing|duckduckgo|yahoo|baidu|yandex)\./i;
const MAX_CANDIDATES = 8;
const PAGE_TIMEOUT_MS = 6_000;
const MAX_PAGE_BYTES = 600_000;

function isPrivateAddress(address: string): boolean {
  if (address.includes(':')) return address === '::1' || /^f[cd]/i.test(address) || /^fe80/i.test(address);
  const [a = 0, b = 0] = address.split('.').map(Number);
  return a === 10 || a === 127 || a === 0 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254);
}

/** Os resultados vêm da web aberta: só segue http(s) para endereço público, nunca rede interna. */
async function isPublicHttpUrl(raw: string): Promise<URL | null> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  if (url.port && url.port !== '80' && url.port !== '443') return null;
  const host = url.hostname;
  if (host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) return null;
  if (isIP(host)) return isPrivateAddress(host) ? null : url;
  try {
    const addrs = await lookup(host, { all: true });
    return addrs.length > 0 && addrs.every((a) => !isPrivateAddress(a.address)) ? url : null;
  } catch {
    return null;
  }
}

@Injectable()
export class SupplierDiscoveryService {
  private readonly logger = new Logger(SupplierDiscoveryService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(CAMOFOX_GATEWAY) private readonly camofox: CamofoxGateway,
  ) {}

  /** Só sugere: nada é cadastrado nem enviado sem uma pessoa decidir. */
  async search(organizationId: string, opportunityId: string, itemId: string): Promise<SupplierSearchResult> {
    const item = await this.prisma.procurementItem.findFirst({
      where: { id: itemId, opportunityId, organizationId },
      select: { description: true },
    });
    if (!item) throw new NotFoundException('Item não encontrado');

    const query = buildSupplierSearchQuery(item.description);
    let results;
    try {
      if (!this.camofox.searchWeb) throw new Error('busca web não suportada pelo gateway');
      results = await this.camofox.searchWeb(query, 15);
    } catch (err) {
      this.logger.warn(`busca de fornecedor falhou: ${(err as Error).message}`);
      throw new BadGatewayException('A busca na web está indisponível agora. Tente de novo em alguns minutos.');
    }

    this.logger.log(`busca "${query}": ${results.length} resultados brutos: ${results.map((r) => new URL(r.url).hostname).join(', ')}`);
    const seen = new Set<string>();
    const picked: Array<{ title: string; url: URL }> = [];
    for (const r of results) {
      const url = await isPublicHttpUrl(r.url);
      if (!url || SEARCH_ENGINES.test(url.hostname) || seen.has(url.hostname)) continue;
      seen.add(url.hostname);
      picked.push({ title: (r.title ?? url.hostname).slice(0, 140), url });
      if (picked.length >= MAX_CANDIDATES) break;
    }

    const candidates = await Promise.all(
      picked.map(async ({ title, url }): Promise<SupplierCandidate> => {
        const marketplace = MARKETPLACES.test(url.hostname + '.');
        const contacts = marketplace ? { emails: [], phones: [], whatsapps: [], cnpjs: [] } : await this.readContacts(url);
        return { title, url: url.toString(), host: url.hostname.replace(/^www\./, ''), marketplace, contacts };
      }),
    );
    return { query, candidates };
  }

  private async readContacts(url: URL): Promise<ExtractedSupplierContacts> {
    const empty = { emails: [], phones: [], whatsapps: [], cnpjs: [] };
    try {
      let current = url;
      let res: Response | null = null;
      // Segue até 3 redirecionamentos, validando cada destino (evita redirecionar para rede interna).
      for (let hop = 0; hop < 4; hop++) {
        res = await fetch(current, {
          redirect: 'manual',
          signal: AbortSignal.timeout(PAGE_TIMEOUT_MS),
          headers: { 'user-agent': 'Mozilla/5.0 (compatible; OpsMindBot/1.0)', accept: 'text/html' },
        });
        const location = res.status >= 300 && res.status < 400 ? res.headers.get('location') : null;
        if (!location) break;
        const next = await isPublicHttpUrl(new URL(location, current).toString());
        if (!next) return empty;
        current = next;
      }
      if (!res) return empty;
      if (!res.ok || !(res.headers.get('content-type') ?? '').includes('text/html')) return empty;
      const buf = Buffer.from(await res.arrayBuffer()).subarray(0, MAX_PAGE_BYTES);
      return extractSupplierContacts(buf.toString('utf8'));
    } catch {
      return empty;
    }
  }
}
