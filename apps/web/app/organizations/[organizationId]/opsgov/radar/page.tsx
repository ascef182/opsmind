'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { parseReaisToCents } from '@opsmind/shared-types';
import { useCurrentMembership } from '@/lib/memberships/use-memberships';
import { useOpportunities } from '@/lib/opsgov/use-procurement';
import { useDispensaRadarSettings, useUpdateDispensaRadarSettings } from '@/lib/opsgov/use-dispensa-radar';
import { OPSGOV_CONVERT_ROLES, OPSGOV_FINANCE_ROLES, type DispensaRadarSettings, type OpportunitySummary } from '@/lib/opsgov/types';
import { brl, centsToReaisInput } from '@/lib/finance/format';
import { ApiError } from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import { Card, FormError } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { Field } from '@/components/finance/finance-ui';
import { cn } from '@/lib/utils';

const HOUR_MS = 3_600_000;

function closesIn(iso: string, now: number): { label: string; urgent: boolean; closed: boolean } {
  const diff = new Date(iso).getTime() - now;
  if (diff <= 0) return { label: 'encerrada', urgent: false, closed: true };
  const hours = Math.floor(diff / HOUR_MS);
  if (hours < 24) return { label: `fecha em ${hours}h`, urgent: true, closed: false };
  return { label: `fecha em ${Math.floor(hours / 24)}d`, urgent: false, closed: false };
}

const fmtClose = (iso: string) =>
  new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

function SettingsCard({ organizationId, settings, canEdit }: { organizationId: string; settings: DispensaRadarSettings; canEdit: boolean }) {
  const update = useUpdateDispensaRadarSettings(organizationId);
  const [ufs, setUfs] = useState(settings.ufs.join(', '));
  const [min, setMin] = useState(centsToReaisInput(settings.minValueCents));
  const [max, setMax] = useState(centsToReaisInput(settings.maxValueCents));
  const [margin, setMargin] = useState(String(settings.minMarginBps / 100));
  const [cash, setCash] = useState(centsToReaisInput(settings.cashCents));
  const [credit, setCredit] = useState(centsToReaisInput(settings.creditCents));
  const [keywords, setKeywords] = useState(settings.usingDefaultKeywords ? '' : settings.keywords.join(', '));
  const [error, setError] = useState<string | null>(null);

  function save(enabled: boolean) {
    setError(null);
    const values = [min, max, cash, credit].map((v) => parseReaisToCents(v || '0'));
    if (values.some((v) => v === null)) return setError('Valores em reais inválidos.');
    const minMarginBps = Math.round(Number.parseFloat(margin.replace(',', '.')) * 100);
    if (!Number.isFinite(minMarginBps)) return setError('Margem inválida.');
    const [minValueCents, maxValueCents, cashCents, creditCents] = values as number[];
    update.mutate(
      {
        enabled,
        ufs: ufs.split(/[\s,;]+/).map((u) => u.trim().toUpperCase()).filter(Boolean),
        keywords: keywords.split(/[,;\n]+/).map((k) => k.trim()).filter(Boolean),
        minValueCents,
        maxValueCents,
        minMarginBps,
        cashCents,
        creditCents,
      },
      { onError: (e) => setError(e instanceof ApiError || e instanceof Error ? e.message : 'Não foi possível salvar.') },
    );
  }

  return (
    <Card className="flex flex-col gap-3 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <h2 className="text-h3">Regras do radar</h2>
          <p className="text-xs text-muted-foreground">
            {settings.enabled ? 'Ligado' : 'Desligado'} · procura no PNCP a cada 2h
            {settings.lastScanAt && ` · última busca ${fmtClose(settings.lastScanAt)}`}
          </p>
        </div>
        {canEdit && (
          <Button size="sm" variant={settings.enabled ? 'secondary' : 'primary'} isLoading={update.isPending} onClick={() => save(!settings.enabled)}>
            {settings.enabled ? 'Desligar' : 'Ligar'}
          </Button>
        )}
      </div>
      <fieldset disabled={!canEdit} className="grid gap-3 md:grid-cols-4">
        <Field label="UFs (ex.: SP, MG)">
          <Input value={ufs} onChange={(e) => setUfs(e.target.value)} />
        </Field>
        <Field label="Item mínimo (R$)">
          <Input inputMode="decimal" value={min} onChange={(e) => setMin(e.target.value)} />
        </Field>
        <Field label="Item máximo (R$)">
          <Input inputMode="decimal" value={max} onChange={(e) => setMax(e.target.value)} />
        </Field>
        <Field label="Margem mínima (%)">
          <Input inputMode="decimal" value={margin} onChange={(e) => setMargin(e.target.value)} />
        </Field>
        <Field label="Caixa disponível (R$)">
          <Input inputMode="decimal" value={cash} onChange={(e) => setCash(e.target.value)} />
        </Field>
        <Field label="Limite do cartão (R$)">
          <Input inputMode="decimal" value={credit} onChange={(e) => setCredit(e.target.value)} />
        </Field>
        <div className="md:col-span-2">
          <Field label="Palavras-chave (vazio = lista padrão de eletro, informática e audiovisual)">
            <Textarea rows={2} value={keywords} onChange={(e) => setKeywords(e.target.value)} />
          </Field>
        </div>
      </fieldset>
      <FormError message={error} />
      {canEdit && (
        <div>
          <Button size="sm" variant="secondary" isLoading={update.isPending} onClick={() => save(settings.enabled)}>
            Salvar regras
          </Button>
        </div>
      )}
    </Card>
  );
}

function RadarRow({ organizationId, o, now }: { organizationId: string; o: OpportunitySummary; now: number }) {
  const close = o.proposalClosesAt ? closesIn(o.proposalClosesAt, now) : null;
  return (
    <li>
      <Link
        href={`/organizations/${organizationId}/opsgov/licitacoes/${o.id}`}
        className="grid gap-2 py-3 hover:bg-ink-900/40 md:grid-cols-[minmax(0,1fr)_auto] md:items-center md:gap-6"
      >
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="truncate text-sm">{o.object}</span>
          <span className="truncate text-xs text-muted-foreground">
            {o.agency}
            {o.estimatedValueCents !== null && ` · ${brl(o.estimatedValueCents)}`}
          </span>
        </span>
        {close && o.proposalClosesAt && (
          <span className={cn('text-xs tabular-nums md:text-right', close.urgent ? 'text-negative-500' : 'text-muted-foreground')}>
            {close.label}
            <span className="block text-muted-foreground">{fmtClose(o.proposalClosesAt)}</span>
          </span>
        )}
      </Link>
    </li>
  );
}

export default function RadarPage() {
  const { organizationId } = useParams<{ organizationId: string }>();
  const { membership } = useCurrentMembership(organizationId);
  const seesFinance = Boolean(membership && OPSGOV_FINANCE_ROLES.includes(membership.role));
  const canEdit = Boolean(membership && OPSGOV_CONVERT_ROLES.includes(membership.role));
  const settings = useDispensaRadarSettings(organizationId, seesFinance);
  const opportunities = useOpportunities(organizationId);
  const [now] = useState(() => Date.now());
  // Dá tempo de cotar com fornecedor e de regularizar certidão antes de ofertar.
  const [minDays, setMinDays] = useState(0);

  const rows = useMemo(
    () =>
      (opportunities.data ?? [])
        .filter((o) => o.source === 'PNCP' && o.status === 'RADAR' && o.proposalClosesAt && new Date(o.proposalClosesAt).getTime() > now + minDays * 86_400_000)
        .sort((a, b) => (a.proposalClosesAt ?? '').localeCompare(b.proposalClosesAt ?? '')),
    [opportunities.data, now, minDays],
  );

  return (
    <div className="flex flex-col gap-6">
      {seesFinance &&
        (settings.data ? (
          <SettingsCard key={settings.data.lastScanAt ?? 'novo'} organizationId={organizationId} settings={settings.data} canEdit={canEdit} />
        ) : (
          <Skeleton className="h-40 w-full" />
        ))}
      <Card className="flex flex-col gap-3 p-5">
        <div className="flex flex-col gap-0.5">
          <h2 className="text-h3">Dispensas abertas no radar</h2>
          <p className="text-xs text-muted-foreground">
            Mais urgentes primeiro. Abra uma para ver os itens e calcular a margem com o custo do fornecedor.
          </p>
          <label className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
            Mostrar só as que fecham daqui a
            <select className="rounded-md border border-border bg-ink-900 px-2 py-1 text-xs" value={minDays} onChange={(e) => setMinDays(Number(e.target.value))}>
              <option value={0}>qualquer prazo</option>
              <option value={2}>2 dias ou mais</option>
              <option value={3}>3 dias ou mais</option>
              <option value={5}>5 dias ou mais</option>
            </select>
          </label>
        </div>
        {opportunities.isLoading ? (
          <Skeleton className="h-40 w-full" />
        ) : rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhuma dispensa aberta no radar agora.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-border">
            {rows.map((o) => (
              <RadarRow key={o.id} organizationId={organizationId} o={o} now={now} />
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
