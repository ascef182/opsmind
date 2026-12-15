import type { PrismaClient } from '@opsmind/database';
import * as Sentry from '@sentry/node';
import type { PncpDispensa, PncpGateway, PncpItem } from '@opsmind/integrations';
import {
  DEFAULT_DISPENSA_KEYWORDS,
  addDays,
  fromDateKey,
  matchedKeywords,
  radarItemsInRange,
  todayInSaoPaulo,
} from '@opsmind/shared-types';
import { withTenantContext } from './tenant-context';

const NOTIFY_ROLES = ['OWNER', 'ADMIN'] as const;
// Teto de páginas por UF (50 por página): SP tem ~350 dispensas abertas; sobra margem sem varrer o país.
const MAX_PAGES_PER_UF = 40;
const LOOKAHEAD_DAYS = 30;

interface Candidate {
  dispensa: PncpDispensa;
  items: PncpItem[];
  inRange: PncpItem[];
  keywords: string[];
}

export interface DispensaRadarScanResult {
  organizations: number;
  created: number;
  refreshed: number;
}

/**
 * Radar de dispensas eletrônicas: lê o PNCP (rede fora de transação, com cache
 * por UF e por compra dentro do mesmo scan) e grava em cada organização com o
 * radar ligado as compras com palavra-chave no objeto, prazo ainda aberto e ao
 * menos um item na faixa de valor. Compra nova entra em RADAR; compra já
 * importada só tem prazo/itens atualizados enquanto ninguém a moveu de RADAR.
 */
export async function scanDispensaRadar(
  prisma: PrismaClient,
  pncp: PncpGateway,
  now: Date = new Date(),
): Promise<DispensaRadarScanResult> {
  const settingsList = await prisma.dispensaRadarSettings.findMany({ where: { enabled: true } });
  const result: DispensaRadarScanResult = { organizations: settingsList.length, created: 0, refreshed: 0 };
  if (settingsList.length === 0) return result;

  const closingUntil = addDays(todayInSaoPaulo(now), LOOKAHEAD_DAYS);
  const byUf = new Map<string, Promise<PncpDispensa[]>>();
  const itemsByControl = new Map<string, Promise<PncpItem[]>>();

  const listUf = (uf: string) => {
    if (!byUf.has(uf)) byUf.set(uf, fetchAllPages(pncp, uf, closingUntil));
    return byUf.get(uf)!;
  };
  const listItems = (d: PncpDispensa) => {
    if (!itemsByControl.has(d.controlNumber)) {
      itemsByControl.set(d.controlNumber, pncp.listItems(d.orgCnpj, d.year, d.sequence));
    }
    return itemsByControl.get(d.controlNumber)!;
  };

  for (const settings of settingsList) {
    try {
      const keywords = settings.keywords.length > 0 ? settings.keywords : DEFAULT_DISPENSA_KEYWORDS;
      const candidates: Candidate[] = [];
      for (const uf of settings.ufs) {
        for (const dispensa of await listUf(uf)) {
          if (!dispensa.proposalClosesAt || new Date(`${dispensa.proposalClosesAt}-03:00`) <= now) continue;
          const matched = matchedKeywords(dispensa.object, keywords);
          if (matched.length === 0) continue;
          const items = await listItems(dispensa).catch((error) => {
            Sentry.captureException(error, { extra: { controlNumber: dispensa.controlNumber } });
            return [] as PncpItem[];
          });
          // Só bens: um MEI de varejo não presta serviço contínuo (telecom, locação, outsourcing).
          const inRange = radarItemsInRange(items.filter((i) => i.kind !== 'SERVICO'), settings);
          if (inRange.length > 0) candidates.push({ dispensa, items, inRange, keywords: matched });
        }
      }

      const counts = await withTenantContext(prisma, settings.organizationId, (tx) =>
        persistCandidates(tx as unknown as PrismaClient, settings.organizationId, candidates, now),
      );
      result.created += counts.created;
      result.refreshed += counts.refreshed;
    } catch (error) {
      Sentry.captureException(error, { extra: { organizationId: settings.organizationId } });
    }
  }
  return result;
}

async function fetchAllPages(pncp: PncpGateway, uf: string, closingUntil: string): Promise<PncpDispensa[]> {
  const all: PncpDispensa[] = [];
  for (let page = 1; page <= MAX_PAGES_PER_UF; page++) {
    const result = await pncp.listOpenDispensas({ uf, closingUntil, page });
    all.push(...result.items);
    if (page >= result.totalPages) break;
  }
  return all;
}

async function persistCandidates(
  tx: PrismaClient,
  organizationId: string,
  candidates: Candidate[],
  now: Date,
): Promise<{ created: number; refreshed: number }> {
  let created = 0;
  let refreshed = 0;
  const createdSummaries: { object: string; closesAt: string | null; city: string | null }[] = [];

  for (const { dispensa, items, inRange, keywords } of candidates) {
    const closesAt = dispensa.proposalClosesAt ? new Date(`${dispensa.proposalClosesAt}-03:00`) : null;
    const existing = await tx.procurementOpportunity.findUnique({
      where: { organizationId_sourceRef: { organizationId, sourceRef: dispensa.controlNumber } },
      select: { id: true, status: true },
    });

    let opportunityId: string;
    if (existing) {
      if (existing.status !== 'RADAR') continue;
      await tx.procurementOpportunity.update({
        where: { id: existing.id },
        data: { proposalClosesAt: closesAt, estimatedValueCents: dispensa.estimatedTotalCents },
      });
      opportunityId = existing.id;
      refreshed++;
    } else {
      const row = await tx.procurementOpportunity.create({
        data: {
          organizationId,
          agency: [dispensa.orgName, dispensa.city && dispensa.uf ? `${dispensa.city}/${dispensa.uf}` : null].filter(Boolean).join(' — '),
          agencyCode: dispensa.orgCnpj,
          modality: 'DISPENSA',
          object: dispensa.object,
          editalUrl: dispensa.pncpUrl,
          proposalDeadline: dispensa.proposalClosesAt ? fromDateKey(dispensa.proposalClosesAt.slice(0, 10)) : null,
          proposalClosesAt: closesAt,
          estimatedValueCents: dispensa.estimatedTotalCents,
          source: 'PNCP',
          sourceRef: dispensa.controlNumber,
          notes: buildNotes(dispensa, inRange, keywords),
          actorType: 'SYSTEM',
          actorId: null,
          statusChanges: { create: { organizationId, fromStatus: null, toStatus: 'RADAR', actorType: 'SYSTEM', actorId: null } },
        },
        select: { id: true },
      });
      opportunityId = row.id;
      created++;
      createdSummaries.push({ object: dispensa.object.slice(0, 120), closesAt: dispensa.proposalClosesAt, city: dispensa.city });
    }

    await tx.procurementItem.createMany({
      data: items.map((i) => ({
        organizationId,
        opportunityId,
        number: i.number,
        description: i.description,
        quantity: i.quantity,
        unit: i.unit,
        estimatedUnitCents: i.estimatedUnitCents,
        estimatedTotalCents: i.estimatedTotalCents,
        isMaterial: i.kind === null ? null : i.kind === 'MATERIAL',
        meEppOnly: i.meEppOnly,
      })),
      skipDuplicates: true,
    });
  }

  await tx.dispensaRadarSettings.update({ where: { organizationId }, data: { lastScanAt: now } });

  if (created > 0) {
    const admins = await tx.membership.findMany({
      where: { organizationId, role: { in: [...NOTIFY_ROLES] } },
      select: { userId: true },
    });
    if (admins.length > 0) {
      await tx.notification.createMany({
        data: admins.map((a) => ({
          organizationId,
          userId: a.userId,
          type: 'opsgov.dispensa_found',
          payload: { count: created, items: createdSummaries.slice(0, 5) } as never,
        })),
      });
    }
  }
  return { created, refreshed };
}

function buildNotes(dispensa: PncpDispensa, inRange: PncpItem[], keywords: string[]): string {
  const lines = [
    `Importada do PNCP (${dispensa.controlNumber}).`,
    dispensa.disputeMode ? `Modo: ${dispensa.disputeMode}.` : null,
    dispensa.legalBasis ? `Amparo: ${dispensa.legalBasis}.` : null,
    dispensa.sourceUrl ? `Sistema de origem: ${dispensa.sourceUrl}` : null,
    `Palavras-chave: ${keywords.join(', ')}.`,
    `Itens na faixa: ${inRange.map((i) => `#${i.number}`).join(', ')}.`,
  ];
  return lines.filter(Boolean).join('\n');
}
