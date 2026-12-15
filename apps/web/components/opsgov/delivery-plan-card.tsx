'use client';

import { useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { DELIVERY_MODE_LABELS, DELIVERY_MODES, parseReaisToCents } from '@opsmind/shared-types';
import { usePncpDocuments, useUpdateDeliveryPlan } from '@/lib/opsgov/use-dispensa-plan';
import type { DeliveryMode, OpportunityDetail } from '@/lib/opsgov/types';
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
