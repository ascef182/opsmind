'use client';

import { useState } from 'react';
import { ExternalLink, Trash2 } from 'lucide-react';
import { parseReaisToCents } from '@opsmind/shared-types';
import { useCreateQuote, useCreateSupplier, useItemQuotes, useRemoveQuote, useSuppliers } from '@/lib/opsgov/use-suppliers';
import { DISPENSA_REASON_LABELS, type ProcurementItem } from '@/lib/opsgov/types';
import { brl, fmtDate } from '@/lib/finance/format';
import { ApiError } from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import { FormError } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Field } from '@/components/finance/finance-ui';
import { cn } from '@/lib/utils';

const NEW_SUPPLIER = '__novo__';
const pct = (bps: number) => `${(bps / 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`;
const errorText = (e: unknown, fallback: string) => (e instanceof ApiError || e instanceof Error ? e.message : fallback);

/** Cotações dos fornecedores para um item, cada uma já com a conta de margem no valor estimado do órgão. */
export function ItemQuotes({ organizationId, opportunityId, item }: { organizationId: string; opportunityId: string; item: ProcurementItem }) {
  const quotes = useItemQuotes(organizationId, opportunityId, item.id);
  const suppliers = useSuppliers(organizationId);
  const createSupplier = useCreateSupplier(organizationId);
  const createQuote = useCreateQuote(organizationId, opportunityId, item.id);
  const removeQuote = useRemoveQuote(organizationId, opportunityId, item.id);
  const [supplierId, setSupplierId] = useState('');
  const [newName, setNewName] = useState('');
  const [cost, setCost] = useState('');
  const [freight, setFreight] = useState('0');
  const [termDays, setTermDays] = useState('28');
  const [validUntil, setValidUntil] = useState('');
  const [url, setUrl] = useState('');
  const [error, setError] = useState<string | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    const unitCostCents = parseReaisToCents(cost);
    const freightCents = parseReaisToCents(freight || '0');
    const paymentTermDays = Number.parseInt(termDays, 10);
    if (unitCostCents === null || freightCents === null) return setError('Custo e frete em reais.');
    if (!Number.isInteger(paymentTermDays) || paymentTermDays < 0) return setError('Prazo inválido.');
    try {
      let id = supplierId;
      if (id === NEW_SUPPLIER || !id) {
        if (!newName.trim()) return setError('Escolha ou cadastre o fornecedor.');
        id = (await createSupplier.mutateAsync({ name: newName.trim(), paymentTermDays })).id;
        setSupplierId(id);
        setNewName('');
      }
      await createQuote.mutateAsync({
        supplierId: id,
        unitCostCents,
        freightCents,
        paymentTermDays,
        validUntil: validUntil || null,
        url: url.trim() || null,
      });
      setCost('');
      setUrl('');
    } catch (e) {
      setError(errorText(e, 'Não foi possível salvar a cotação.'));
    }
  }

  return (
    <div className="flex flex-col gap-3 rounded-md bg-ink-900/40 p-3">
      <p className="text-xs text-muted-foreground">
        Cotações · a conta usa o lance no valor estimado pelo órgão ({item.estimatedUnitCents === null ? 'sem estimativa' : `${brl(item.estimatedUnitCents)}/un.`})
      </p>
      {(quotes.data ?? []).length > 0 && (
        <ul className="flex flex-col divide-y divide-border">
          {quotes.data!.map((q) => (
            <li key={q.id} className="grid gap-1 py-2 text-sm md:grid-cols-[minmax(0,1fr)_auto_auto] md:items-center md:gap-4">
              <span className="flex min-w-0 flex-col">
                <span className="flex items-center gap-2">
                  {q.supplier.name}
                  {q.url && (
                    <a href={q.url} target="_blank" rel="noopener noreferrer" className="text-accent-500" aria-label="Abrir cotação">
                      <ExternalLink className="size-3" aria-hidden />
                    </a>
                  )}
                </span>
                <span className="text-xs text-muted-foreground">
                  {brl(q.unitCostCents)}/un. · frete {brl(q.freightCents)}{q.deliveryCostCents ? ` + entrega ${brl(q.deliveryCostCents)}` : ''} · {q.paymentTermDays === 0 ? 'à vista' : `${q.paymentTermDays} dias`}
                  {q.validUntil && ` · vale até ${fmtDate(q.validUntil)}`}
                </span>
              </span>
              {q.evaluation ? (
                <span className={cn('text-xs md:text-right', q.evaluation.viable ? 'text-positive-500' : 'text-negative-500')}>
                  margem {pct(q.evaluation.marginBps)} · lucro {brl(q.evaluation.profitCents)}
                  {!q.evaluation.viable && (
                    <span className="block">{q.evaluation.reasons.map((r) => DISPENSA_REASON_LABELS[r]).join(' · ')}</span>
                  )}
                  <span className="block text-muted-foreground">lance mínimo {brl(q.evaluation.minBidUnitPriceCents)}/un.</span>
                </span>
              ) : (
                <span className="text-xs text-muted-foreground">sem estimativa do órgão</span>
              )}
              <Button
                size="sm"
                variant="ghost"
                aria-label="Apagar cotação"
                isLoading={removeQuote.isPending && removeQuote.variables === q.id}
                onClick={() => removeQuote.mutate(q.id)}
              >
                <Trash2 className="size-4" aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={submit} className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Field label="Fornecedor">
          <Select value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
            <option value="">Escolha…</option>
            {(suppliers.data ?? []).map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
            <option value={NEW_SUPPLIER}>+ Novo fornecedor</option>
          </Select>
        </Field>
        {(supplierId === NEW_SUPPLIER || (!supplierId && (suppliers.data ?? []).length === 0)) && (
          <Field label="Nome do novo fornecedor">
            <Input value={newName} onChange={(e) => setNewName(e.target.value)} />
          </Field>
        )}
        <Field label="Custo (R$/un.)">
          <Input inputMode="decimal" value={cost} onChange={(e) => setCost(e.target.value)} />
        </Field>
        <Field label="Frete total (R$)">
          <Input inputMode="decimal" value={freight} onChange={(e) => setFreight(e.target.value)} />
        </Field>
        <Field label="Prazo para pagar (dias)">
          <Input inputMode="numeric" value={termDays} onChange={(e) => setTermDays(e.target.value)} />
        </Field>
        <Field label="Cotação vale até">
          <Input type="date" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} />
        </Field>
        <Field label="Link da cotação">
          <Input type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://" />
        </Field>
        <div className="col-span-2 flex items-end gap-3 md:col-span-4">
          <Button type="submit" size="sm" variant="secondary" isLoading={createQuote.isPending || createSupplier.isPending}>
            Adicionar cotação
          </Button>
          <FormError message={error} />
        </div>
      </form>
    </div>
  );
}
