'use client';

import { useState } from 'react';
import { CheckCircle2, Circle } from 'lucide-react';
import { FULFILLMENT_STAGES, FULFILLMENT_STAGE_INFO, parseReaisToCents } from '@opsmind/shared-types';
import { useFulfillment, useRecordFulfillment } from '@/lib/opsgov/use-fulfillment';
import type { FulfillmentStage } from '@/lib/opsgov/types';
import { brl, fmtDate, todayKey } from '@/lib/finance/format';
import { ApiError } from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import { Card, FormError } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Field } from '@/components/finance/finance-ui';
import { cn } from '@/lib/utils';

const DOCUMENT_LABEL: Partial<Record<FulfillmentStage, string>> = {
  EMPENHO: 'Nº da nota de empenho',
  PEDIDO_FORNECEDOR: 'Nº do pedido',
  NOTA_FISCAL: 'Nº da nota fiscal',
};
const AMOUNT_LABEL: Partial<Record<FulfillmentStage, string>> = {
  EMPENHO: 'Valor empenhado (R$)',
  PEDIDO_FORNECEDOR: 'Valor do pedido (R$)',
  NOTA_FISCAL: 'Valor da nota (R$)',
  PAGO: 'Valor recebido (R$)',
};

function NextStageForm({ organizationId, opportunityId, stage }: { organizationId: string; opportunityId: string; stage: FulfillmentStage }) {
  const record = useRecordFulfillment(organizationId, opportunityId);
  const info = FULFILLMENT_STAGE_INFO[stage];
  const [occurredOn, setOccurredOn] = useState(todayKey());
  const [dueDate, setDueDate] = useState('');
  const [documentNumber, setDocumentNumber] = useState('');
  const [amount, setAmount] = useState('');
  const [error, setError] = useState<string | null>(null);

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    const amountCents = amount.trim() ? parseReaisToCents(amount) : null;
    if (amount.trim() && amountCents === null) return setError('Valor inválido.');
    record.mutate(
      { stage, occurredOn, dueDate: dueDate || null, documentNumber: documentNumber.trim() || null, amountCents },
      { onError: (e) => setError(e instanceof ApiError || e instanceof Error ? e.message : 'Não foi possível registrar.') },
    );
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3 rounded-md bg-ink-900/40 p-3">
      <p className="text-sm">
        Próxima etapa: <span className="font-medium">{info.label}</span>
        <span className="block text-xs text-muted-foreground">{info.hint}</span>
      </p>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Field label="Data">
          <Input type="date" value={occurredOn} onChange={(e) => setOccurredOn(e.target.value)} />
        </Field>
        {info.dueDateLabel && (
          <Field label={info.dueDateLabel}>
            <Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          </Field>
        )}
        {DOCUMENT_LABEL[stage] && (
          <Field label={DOCUMENT_LABEL[stage]!}>
            <Input value={documentNumber} onChange={(e) => setDocumentNumber(e.target.value)} />
          </Field>
        )}
        {AMOUNT_LABEL[stage] && (
          <Field label={AMOUNT_LABEL[stage]!}>
            <Input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </Field>
        )}
      </div>
      <div className="flex items-center gap-3">
        <Button type="submit" size="sm" variant="secondary" isLoading={record.isPending}>
          Registrar
        </Button>
        <FormError message={error} />
      </div>
    </form>
  );
}

/** Linha do tempo da execução de uma licitação ganha, do empenho ao pagamento. */
export function FulfillmentCard({ organizationId, opportunityId, canWrite }: { organizationId: string; opportunityId: string; canWrite: boolean }) {
  const fulfillment = useFulfillment(organizationId, opportunityId);
  if (fulfillment.isLoading) return <Skeleton className="h-48 w-full" />;
  if (!fulfillment.data) return null;
  const { events, nextStage, alerts } = fulfillment.data;
  const byStage = new Map(events.map((e) => [e.stage, e]));

  return (
    <Card className="flex flex-col gap-3 p-5">
      <h2 className="text-h3">Execução</h2>
      {alerts.map((a) => (
        <p key={a.message} className={cn('text-sm', a.severity === 'ATRASADO' ? 'text-negative-500' : 'text-foreground')}>
          {a.message}
        </p>
      ))}
      <ol className="flex flex-col gap-2">
        {FULFILLMENT_STAGES.map((stage) => {
          const e = byStage.get(stage);
          return (
            <li key={stage} className="flex items-start gap-2 text-sm">
              {e ? (
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-positive-500" aria-hidden />
              ) : (
                <Circle className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
              )}
              <span className={cn(!e && 'text-muted-foreground')}>
                {FULFILLMENT_STAGE_INFO[stage].label}
                {e && (
                  <span className="block text-xs text-muted-foreground">
                    {fmtDate(e.occurredOn)}
                    {e.documentNumber && ` · ${e.documentNumber}`}
                    {e.amountCents !== null && ` · ${brl(e.amountCents)}`}
                    {e.dueDate && ` · ${FULFILLMENT_STAGE_INFO[stage].dueDateLabel?.toLowerCase()} ${fmtDate(e.dueDate)}`}
                  </span>
                )}
              </span>
            </li>
          );
        })}
      </ol>
      {canWrite && nextStage && (
        <NextStageForm key={nextStage} organizationId={organizationId} opportunityId={opportunityId} stage={nextStage} />
      )}
    </Card>
  );
}
