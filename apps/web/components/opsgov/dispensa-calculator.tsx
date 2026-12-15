'use client';

import { useState } from 'react';
import { parseReaisToCents } from '@opsmind/shared-types';
import { useEvaluateDispensa } from '@/lib/opsgov/use-dispensa-radar';
import { DISPENSA_REASON_LABELS, type ProcurementItem } from '@/lib/opsgov/types';
import { brl, centsToReaisInput } from '@/lib/finance/format';
import { ApiError } from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import { FormError } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Field } from '@/components/finance/finance-ui';
import { cn } from '@/lib/utils';

const pct = (bps: number) => `${(bps / 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`;

/** Conta de um item: custo do fornecedor + frete + cartão contra o lance; a API aplica a política da org. */
export function DispensaItemCalculator({ organizationId, item }: { organizationId: string; item: ProcurementItem }) {
  const evaluate = useEvaluateDispensa(organizationId);
  const [bid, setBid] = useState(item.estimatedUnitCents === null ? '' : centsToReaisInput(item.estimatedUnitCents));
  const [cost, setCost] = useState('');
  const [freight, setFreight] = useState('0');
  const [termDays, setTermDays] = useState('28');
  const [cardFee, setCardFee] = useState('0');
  const [error, setError] = useState<string | null>(null);
  const quantity = Math.max(1, Math.round(item.quantity));

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    const bidUnitPriceCents = parseReaisToCents(bid);
    const supplierUnitCostCents = parseReaisToCents(cost);
    const freightCents = parseReaisToCents(freight || '0');
    const supplierPaymentTermDays = Number.parseInt(termDays, 10);
    const cardFeeBps = Math.round(Number.parseFloat(cardFee.replace(',', '.') || '0') * 100);
    if (bidUnitPriceCents === null || supplierUnitCostCents === null || freightCents === null) {
      return setError('Preencha lance, custo e frete em reais.');
    }
    if (!Number.isInteger(supplierPaymentTermDays) || supplierPaymentTermDays < 0) return setError('Prazo do fornecedor inválido.');
    if (!Number.isFinite(cardFeeBps) || cardFeeBps < 0) return setError('Taxa do cartão inválida.');
    evaluate.mutate(
      { quantity, bidUnitPriceCents, supplierUnitCostCents, freightCents, supplierPaymentTermDays, cardFeeBps },
      { onError: (e) => setError(e instanceof ApiError || e instanceof Error ? e.message : 'Não foi possível calcular.') },
    );
  }

  const r = evaluate.data;
  return (
    <form onSubmit={submit} className="flex flex-col gap-3 rounded-md bg-ink-900/40 p-3">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <Field label="Seu lance (R$/un.)">
          <Input inputMode="decimal" value={bid} onChange={(e) => setBid(e.target.value)} />
        </Field>
        <Field label="Custo fornecedor (R$/un.)">
          <Input inputMode="decimal" value={cost} onChange={(e) => setCost(e.target.value)} />
        </Field>
        <Field label="Frete total (R$)">
          <Input inputMode="decimal" value={freight} onChange={(e) => setFreight(e.target.value)} />
        </Field>
        <Field label="Prazo fornecedor (dias)">
          <Input inputMode="numeric" value={termDays} onChange={(e) => setTermDays(e.target.value)} />
        </Field>
        <Field label="Taxa do cartão (%)">
          <Input inputMode="decimal" value={cardFee} onChange={(e) => setCardFee(e.target.value)} />
        </Field>
      </div>
      <div className="flex items-center gap-3">
        <Button type="submit" size="sm" variant="secondary" isLoading={evaluate.isPending}>
          Calcular
        </Button>
        <span className="text-xs text-muted-foreground">Quantidade: {quantity}</span>
      </div>
      <FormError message={error} />
      {r && (
        <div className="flex flex-col gap-1 text-sm">
          <p className={cn('font-medium', r.viable ? 'text-positive-500' : 'text-negative-500')}>
            {r.viable ? 'Vale disputar' : 'Não vale nas regras atuais'} · margem {pct(r.marginBps)} · lucro {brl(r.profitCents)}
          </p>
          <p className="text-muted-foreground">
            Receita {brl(r.revenueCents)} · custo {brl(r.totalCostCents)} · menor lance mantendo a margem mínima:{' '}
            <span className="tabular-nums text-foreground">{brl(r.minBidUnitPriceCents)}/un.</span>
          </p>
          {r.reasons.map((reason) => (
            <p key={reason} className="text-negative-500">
              {DISPENSA_REASON_LABELS[reason]}
            </p>
          ))}
          {r.uncoveredCash && (
            <p className="text-muted-foreground">
              O governo deve pagar {r.cashGapDays} dias depois do vencimento do fornecedor: cubra com o cartão.
            </p>
          )}
        </div>
      )}
    </form>
  );
}
