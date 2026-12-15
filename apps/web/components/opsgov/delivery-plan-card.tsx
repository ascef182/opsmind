'use client';

import { useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { DELIVERY_MODE_LABELS, DELIVERY_MODES, parseReaisToCents } from '@opsmind/shared-types';
import { usePncpDocuments, useReadEdital, useTriageEdital, useUpdateDeliveryPlan } from '@/lib/opsgov/use-dispensa-plan';
import { useAddRequirement } from '@/lib/opsgov/use-procurement';
import type { DeliveryMode, EditalReading, OpportunityDetail } from '@/lib/opsgov/types';
import { brl, centsToReaisInput, fmtDate } from '@/lib/finance/format';
import { ApiError } from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import { Card, FormError } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Field } from '@/components/finance/finance-ui';

function DeliveryForm({ organizationId, o }: { organizationId: string; o: OpportunityDetail }) {
  const update = useUpdateDeliveryPlan(organizationId, o.id);
  const d = o.delivery;
  const [address, setAddress] = useState(d.address ?? '');
  const [days, setDays] = useState(d.deadlineDays === null ? '' : String(d.deadlineDays));
  const [mode, setMode] = useState<DeliveryMode | ''>(d.mode ?? '');
  const [cost, setCost] = useState(d.costCents === null ? '' : centsToReaisInput(d.costCents));
  const [notes, setNotes] = useState(d.notes ?? '');
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    const costCents = cost.trim() ? parseReaisToCents(cost) : null;
    if (cost.trim() && costCents === null) return setError('Custo de entrega inválido.');
    const deadlineDays = days.trim() ? Number.parseInt(days, 10) : null;
    if (deadlineDays !== null && (!Number.isInteger(deadlineDays) || deadlineDays < 0)) return setError('Prazo em dias inválido.');
    update.mutate(
      { address: address.trim() || null, deadlineDays, mode: mode || null, costCents, notes: notes.trim() || null },
      { onSuccess: () => setSaved(true), onError: (e) => setError(e instanceof ApiError || e instanceof Error ? e.message : 'Não foi possível salvar.') },
    );
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <div className="grid gap-3 md:grid-cols-2">
        <Field label="Endereço de entrega">
          <Input value={address} onChange={(e) => { setSaved(false); setAddress(e.target.value); }} />
        </Field>
        <Field label="Prazo para entregar (dias após o empenho)">
          <Input inputMode="numeric" value={days} onChange={(e) => { setSaved(false); setDays(e.target.value); }} />
        </Field>
        <Field label="Como vai chegar lá">
          <Select value={mode} onChange={(e) => { setSaved(false); setMode(e.target.value as DeliveryMode | ''); }}>
            <option value="">Ainda não decidi</option>
            {DELIVERY_MODES.map((m) => (
              <option key={m} value={m}>
                {DELIVERY_MODE_LABELS[m]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Custo da entrega (R$)" hint="Soma no frete da conta de margem.">
          <Input inputMode="decimal" value={cost} onChange={(e) => { setSaved(false); setCost(e.target.value); }} />
        </Field>
      </div>
      <Field label="Observações (horário de recebimento, contato, exigências do edital)">
        <Textarea rows={2} value={notes} onChange={(e) => { setSaved(false); setNotes(e.target.value); }} />
      </Field>
      <FormError message={error} />
      <div className="flex items-center gap-3">
        <Button type="submit" size="sm" variant="secondary" isLoading={update.isPending}>
          Salvar entrega
        </Button>
        {saved && <span className="text-xs text-positive-500">Salvo.</span>}
      </div>
    </form>
  );
}

const VERDICT_STYLE = {
  DA_PARA: { label: 'Dá para aplicar', tone: 'text-positive-500' },
  COM_RESSALVAS: { label: 'Dá, mas com ressalvas', tone: 'text-accent-500' },
  DIFICIL: { label: 'Difícil para um MEI revendedor', tone: 'text-negative-500' },
} as const;

/** Triagem por regras (sem IA): lê os PDFs do PNCP e diz se vale abrir o edital inteiro. */
function EditalTriagePanel({ organizationId, o }: { organizationId: string; o: OpportunityDetail }) {
  const triage = useTriageEdital(organizationId, o.id);
  const t = triage.data;
  return (
    <div className="flex flex-col gap-3 rounded-md bg-ink-900/40 p-3">
      <div className="flex flex-wrap items-center gap-3">
        <Button size="sm" variant="secondary" isLoading={triage.isPending} onClick={() => triage.mutate()}>
          Triagem do edital (grátis)
        </Button>
        <span className="text-xs text-muted-foreground">Lê os PDFs do PNCP e aponta exclusividade, habilitação, prazos, amostra e multa. Sem IA, sem custo.</span>
      </div>
      <FormError message={triage.error ? (triage.error instanceof ApiError || triage.error instanceof Error ? triage.error.message : 'A triagem falhou.') : null} />
      {t && (
        <div className="flex flex-col gap-2 text-sm">
          <p className={`font-medium ${VERDICT_STYLE[t.verdict].tone}`}>{VERDICT_STYLE[t.verdict].label}</p>
          {t.positives.map((p) => (
            <p key={p} className="text-xs">
              <span className="text-positive-500">＋ </span>
              {p}
            </p>
          ))}
          {t.concerns.map((c) => (
            <p key={c} className="text-xs">
              <span className="text-negative-500">！ </span>
              {c}
            </p>
          ))}
          <ul className="flex flex-col gap-1">
            {t.findings.map((f) => (
              <li key={`${f.label}:${f.value}`} className="text-xs">
                <span className="text-muted-foreground">{f.label}: </span>
                {f.value}
                {f.evidence && <span className="block text-muted-foreground [overflow-wrap:anywhere]">“{f.evidence}”</span>}
              </li>
            ))}
          </ul>
          <p className="text-xs text-muted-foreground">
            Li: {t.documentsRead.join(' · ')}
            {t.truncated && ' (documento longo: li só o começo)'}. É uma triagem por palavras do texto, não um parecer: confirme no edital antes de ofertar.
          </p>
        </div>
      )}
    </div>
  );
}

/** Sugestão da IA a partir dos PDFs do PNCP. Nada é gravado até a pessoa confirmar o que quer aproveitar. */
function EditalReadingPanel({ organizationId, o }: { organizationId: string; o: OpportunityDetail }) {
  const read = useReadEdital(organizationId, o.id);
  const update = useUpdateDeliveryPlan(organizationId, o.id);
  const addRequirement = useAddRequirement(organizationId, o.id);
  const [result, setResult] = useState<EditalReading | null>(null);
  const [chosen, setChosen] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [applied, setApplied] = useState(false);

  async function run() {
    setError(null);
    setApplied(false);
    try {
      const r = await read.mutateAsync();
      setResult(r);
      setChosen(new Set(r.requiredDocuments));
    } catch (e) {
      setError(e instanceof ApiError || e instanceof Error ? e.message : 'Não foi possível ler o edital.');
    }
  }

  async function apply() {
    if (!result) return;
    setError(null);
    try {
      const patch: Record<string, unknown> = {};
      if (result.deliveryAddress && !o.delivery.address) patch.address = result.deliveryAddress;
      if (result.deliveryDeadlineDays !== null && o.delivery.deadlineDays === null) patch.deadlineDays = result.deliveryDeadlineDays;
      if (result.notes && !o.delivery.notes) patch.notes = result.notes;
      if (Object.keys(patch).length > 0) await update.mutateAsync(patch);
      const existing = new Set(o.requirements.map((r) => r.description.trim().toLowerCase()));
      for (const description of chosen) {
        if (existing.has(description.toLowerCase())) continue;
        await addRequirement.mutateAsync({ type: 'DOCUMENTO', description });
      }
      setApplied(true);
    } catch (e) {
      setError(e instanceof ApiError || e instanceof Error ? e.message : 'Não foi possível aplicar.');
    }
  }

  return (
    <div className="flex flex-col gap-3 rounded-md bg-ink-900/40 p-3">
      <div className="flex flex-wrap items-center gap-3">
        <Button size="sm" variant="secondary" isLoading={read.isPending} onClick={run}>
          Ler edital com IA
        </Button>
        <span className="text-xs text-muted-foreground">Lê os PDFs do PNCP, dá um parecer e sugere entrega e documentos. Gasta centavos de IA por leitura (ou nada, em provedor gratuito).</span>
      </div>
      <FormError message={error} />
      {result && (
        <div className="flex flex-col gap-2 text-sm">
          <p className="text-xs text-muted-foreground">
            Li: {result.documentsRead.join(' · ')}
            {result.truncated && ' (documento longo: li só o começo)'} · custo US$ {result.costUsd.toFixed(3)}. Confira antes de aplicar: a IA pode errar.
          </p>
          {result.canApply && (
            <p className={`font-medium ${result.canApply === 'sim' ? 'text-positive-500' : result.canApply === 'nao' ? 'text-negative-500' : 'text-accent-500'}`}>
              {result.canApply === 'sim' ? 'Parece viável para um MEI revendedor' : result.canApply === 'nao' ? 'Parece inviável para um MEI revendedor' : 'Depende: confira os pontos abaixo'}
              {result.blockers.length > 0 && <span className="block text-xs font-normal text-foreground">{result.blockers.join(' · ')}</span>}
            </p>
          )}
          {[
            ['Endereço de entrega', result.deliveryAddress, result.evidence.deliveryAddress],
            ['Prazo de entrega', result.deliveryDeadlineDays === null ? null : `${result.deliveryDeadlineDays} dias`, result.evidence.deliveryDeadlineDays],
            ['Prazo de pagamento do órgão', result.paymentDeadlineDays === null ? null : `${result.paymentDeadlineDays} dias`, result.evidence.paymentDeadlineDays],
          ].map(([label, value, evidence]) => (
            <p key={label as string}>
              <span className="text-muted-foreground">{label}: </span>
              {value ?? 'o edital não diz'}
              {evidence && <span className="block text-xs text-muted-foreground [overflow-wrap:anywhere]">“{evidence}”</span>}
            </p>
          ))}
          {result.notes && (
            <p>
              <span className="text-muted-foreground">Atenção: </span>
              {result.notes}
            </p>
          )}
          {result.requiredDocuments.length > 0 && (
            <div className="flex flex-col gap-1">
              <span className="text-muted-foreground">Documentos exigidos (marque os que entram no checklist):</span>
              {result.requiredDocuments.map((d) => (
                <label key={d} className="flex items-start gap-2 text-sm">
                  <input
                    type="checkbox"
                    className="mt-1"
                    checked={chosen.has(d)}
                    onChange={(e) => {
                      const next = new Set(chosen);
                      if (e.target.checked) next.add(d);
                      else next.delete(d);
                      setChosen(next);
                    }}
                  />
                  <span className="[overflow-wrap:anywhere]">{d}</span>
                </label>
              ))}
            </div>
          )}
          <div className="flex items-center gap-3">
            <Button size="sm" isLoading={update.isPending || addRequirement.isPending} onClick={apply}>
              Aplicar na entrega e no checklist
            </Button>
            {applied && <span className="text-xs text-positive-500">Aplicado. Só preenche o que estava vazio.</span>}
          </div>
        </div>
      )}
    </div>
  );
}

/** Entrega e anexos do edital: o que decide se dá para cumprir a dispensa. */
export function DeliveryPlanCard({ organizationId, o, canWrite }: { organizationId: string; o: OpportunityDetail; canWrite: boolean }) {
  const docs = usePncpDocuments(organizationId, o.id, o.source === 'PNCP');
  return (
    <Card className="flex flex-col gap-4 p-5">
      <h2 className="text-h3">Entrega e anexos</h2>
      {o.source === 'PNCP' && (
        <div className="flex flex-col gap-1">
          <p className="text-xs text-muted-foreground">Anexos publicados no PNCP (edital, termo de referência). Leia o prazo e o endereço de entrega neles.</p>
          {docs.isLoading && <p className="text-sm text-muted-foreground">Buscando anexos…</p>}
          {docs.isError && <p className="text-sm text-muted-foreground">O PNCP não respondeu agora. Abra o edital pelo link do portal.</p>}
          {(docs.data ?? []).map((d) => (
            <a key={d.url} href={d.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sm text-accent-500 hover:underline">
              <ExternalLink className="size-3 shrink-0" aria-hidden />
              <span className="min-w-0 truncate">{d.kind}: {d.title}</span>
              {d.publishedAt && <span className="shrink-0 text-xs text-muted-foreground">({fmtDate(d.publishedAt.slice(0, 10))})</span>}
            </a>
          ))}
          {docs.data && docs.data.length === 0 && <p className="text-sm text-muted-foreground">Nenhum anexo publicado.</p>}
        </div>
      )}
      {canWrite && o.source === 'PNCP' && <EditalTriagePanel organizationId={organizationId} o={o} />}
      {canWrite && o.source === 'PNCP' && <EditalReadingPanel organizationId={organizationId} o={o} />}
      {canWrite ? (
        <DeliveryForm key={JSON.stringify(o.delivery)} organizationId={organizationId} o={o} />
      ) : (
        <p className="text-sm text-muted-foreground">
          {o.delivery.address ?? 'Sem endereço'} · {o.delivery.mode ? DELIVERY_MODE_LABELS[o.delivery.mode] : 'modo não definido'}
          {o.delivery.costCents !== null && ` · ${brl(o.delivery.costCents)}`}
        </p>
      )}
    </Card>
  );
}
