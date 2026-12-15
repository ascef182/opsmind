'use client';

import { useState } from 'react';
import { SUPPLIER_INQUIRY_STATUS_LABELS, SUPPLIER_INQUIRY_STATUSES } from '@opsmind/shared-types';
import { useInquiryMessage, useItemInquiries, useSuppliers, useUpsertInquiry } from '@/lib/opsgov/use-suppliers';
import type { SupplierInquiry, SupplierInquiryStatus } from '@/lib/opsgov/types';
import { fmtDate } from '@/lib/finance/format';
import { ApiError } from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import { FormError } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Field } from '@/components/finance/finance-ui';
import { cn } from '@/lib/utils';

const errorText = (e: unknown, fallback: string) => (e instanceof ApiError || e instanceof Error ? e.message : fallback);
const yesNo = (v: boolean | null) => (v === null ? 'não sei' : v ? 'sim' : 'não');
const triToValue = (v: boolean | null) => (v === null ? '' : v ? 'sim' : 'nao');
const valueToTri = (v: string): boolean | null => (v === '' ? null : v === 'sim');

const STATUS_TONE: Record<SupplierInquiryStatus, string> = {
  A_CONTATAR: 'text-muted-foreground',
  CONTATADO: 'text-accent-500',
  CONFIRMOU: 'text-positive-500',
  RECUSOU: 'text-negative-500',
  SEM_RESPOSTA: 'text-muted-foreground',
};

/** WhatsApp aceita só dígitos com DDI; telefone de 10 ou 11 dígitos é nacional. */
function whatsappUrl(phone: string | null, text: string): string | null {
  if (!phone) return null;
  const full = phone.length <= 11 ? `55${phone}` : phone;
  return `https://wa.me/${full}?text=${encodeURIComponent(text)}`;
}

function InquiryRow({ organizationId, opportunityId, itemId, q, canWrite }: { organizationId: string; opportunityId: string; itemId: string; q: SupplierInquiry; canWrite: boolean }) {
  const upsert = useUpsertInquiry(organizationId, opportunityId, itemId);
  const message = useInquiryMessage(organizationId, opportunityId, itemId);
  const [status, setStatus] = useState<SupplierInquiryStatus>(q.status);
  const [hasProduct, setHasProduct] = useState(triToValue(q.hasProduct));
  const [canDeliver, setCanDeliver] = useState(triToValue(q.canDeliver));
  const [term, setTerm] = useState(q.paymentTermDays === null ? '' : String(q.paymentTermDays));
  const [notes, setNotes] = useState(q.notes ?? '');
  const [text, setText] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function save(next?: SupplierInquiryStatus) {
    setError(null);
    const paymentTermDays = term.trim() ? Number.parseInt(term, 10) : null;
    if (paymentTermDays !== null && (!Number.isInteger(paymentTermDays) || paymentTermDays < 0)) return setError('Prazo inválido.');
    const newStatus = next ?? status;
    setStatus(newStatus);
    upsert.mutate(
      { supplierId: q.supplier.id, status: newStatus, hasProduct: valueToTri(hasProduct), canDeliver: valueToTri(canDeliver), paymentTermDays, notes: notes.trim() || null },
      { onError: (e) => setError(errorText(e, 'Não foi possível salvar.')) },
    );
  }

  async function draft() {
    setError(null);
    try {
      setText((await message.mutateAsync(q.supplier.id)).text);
    } catch (e) {
      setError(errorText(e, 'Não foi possível gerar a mensagem.'));
    }
  }

  const wa = text ? whatsappUrl(q.supplier.phone, text) : null;
  const mail = text && q.supplier.email ? `mailto:${q.supplier.email}?subject=${encodeURIComponent('Cotação para fornecimento')}&body=${encodeURIComponent(text)}` : null;

  return (
    <li className="flex flex-col gap-2 py-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-medium">{q.supplier.name}</span>
        <span className={cn('text-xs', STATUS_TONE[q.status])}>
          {SUPPLIER_INQUIRY_STATUS_LABELS[q.status]}
          {q.contactedAt && ` · contatado em ${fmtDate(q.contactedAt.slice(0, 10))}`}
          {q.repliedAt && ` · respondeu em ${fmtDate(q.repliedAt.slice(0, 10))}`}
        </span>
      </div>
      {q.status !== 'A_CONTATAR' && (q.hasProduct !== null || q.canDeliver !== null || q.paymentTermDays !== null) && (
        <p className="text-xs text-muted-foreground">
          Tem o produto: {yesNo(q.hasProduct)} · entrega: {yesNo(q.canDeliver)} · pagamento: {q.paymentTermDays === null ? 'não sei' : q.paymentTermDays === 0 ? 'à vista' : `${q.paymentTermDays} dias`}
        </p>
      )}
      {canWrite && (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
            <Field label="Situação">
              <Select value={status} onChange={(e) => setStatus(e.target.value as SupplierInquiryStatus)}>
                {SUPPLIER_INQUIRY_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {SUPPLIER_INQUIRY_STATUS_LABELS[s]}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Tem o produto?">
              <Select value={hasProduct} onChange={(e) => setHasProduct(e.target.value)}>
                <option value="">Não sei</option>
                <option value="sim">Sim</option>
                <option value="nao">Não</option>
              </Select>
            </Field>
            <Field label="Entrega?">
              <Select value={canDeliver} onChange={(e) => setCanDeliver(e.target.value)}>
                <option value="">Não sei</option>
                <option value="sim">Sim</option>
                <option value="nao">Não</option>
              </Select>
            </Field>
            <Field label="Pagamento (dias)" hint="0 = à vista">
              <Input inputMode="numeric" value={term} onChange={(e) => setTerm(e.target.value)} />
            </Field>
            <Field label="Observações">
              <Input value={notes} onChange={(e) => setNotes(e.target.value)} />
            </Field>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="secondary" isLoading={upsert.isPending} onClick={() => save()}>
              Salvar
            </Button>
            <Button size="sm" variant="ghost" isLoading={message.isPending} onClick={draft}>
              Gerar mensagem
            </Button>
          </div>
        </>
      )}
      {text && (
        <div className="flex flex-col gap-2 rounded-md bg-ink-900/60 p-3">
          <pre className="whitespace-pre-wrap text-xs [overflow-wrap:anywhere]">{text}</pre>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="secondary"
              onClick={async () => {
                await navigator.clipboard.writeText(text);
                setCopied(true);
              }}
            >
              {copied ? 'Copiada' : 'Copiar'}
            </Button>
            {wa && (
              <a href={wa} target="_blank" rel="noopener noreferrer" onClick={() => canWrite && q.status === 'A_CONTATAR' && save('CONTATADO')} className="inline-flex h-8 items-center rounded-md border border-border px-3 text-xs hover:bg-ink-800">
                Abrir no WhatsApp
              </a>
            )}
            {mail && (
              <a href={mail} onClick={() => canWrite && q.status === 'A_CONTATAR' && save('CONTATADO')} className="inline-flex h-8 items-center rounded-md border border-border px-3 text-xs hover:bg-ink-800">
                Abrir no e-mail
              </a>
            )}
          </div>
          <p className="text-xs text-muted-foreground">A mensagem não leva o valor do órgão. Você revisa e envia: o sistema não manda nada sozinho.</p>
        </div>
      )}
      <FormError message={error} />
    </li>
  );
}

/** Contato com fornecedores para um item: quem foi consultado, se tem o produto, se entrega e como paga. */
export function ItemInquiries({ organizationId, opportunityId, itemId, canWrite }: { organizationId: string; opportunityId: string; itemId: string; canWrite: boolean }) {
  const inquiries = useItemInquiries(organizationId, opportunityId, itemId);
  const suppliers = useSuppliers(organizationId);
  const upsert = useUpsertInquiry(organizationId, opportunityId, itemId);
  const [supplierId, setSupplierId] = useState('');
  const asked = new Set((inquiries.data ?? []).map((i) => i.supplier.id));
  const available = (suppliers.data ?? []).filter((s) => !asked.has(s.id));

  return (
    <div className="flex flex-col gap-2 rounded-md bg-ink-900/40 p-3">
      <p className="text-xs text-muted-foreground">Fornecedores consultados para este item</p>
      {(inquiries.data ?? []).length === 0 && <p className="text-sm text-muted-foreground">Ninguém consultado ainda.</p>}
      <ul className="flex flex-col divide-y divide-border">
        {(inquiries.data ?? []).map((q) => (
          <InquiryRow key={`${q.id}:${q.status}:${q.notes}`} organizationId={organizationId} opportunityId={opportunityId} itemId={itemId} q={q} canWrite={canWrite} />
        ))}
      </ul>
      {canWrite && available.length > 0 && (
        <div className="flex items-end gap-2">
          <Field label="Consultar fornecedor">
            <Select value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
              <option value="">Escolha…</option>
              {available.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          </Field>
          <Button
            size="sm"
            variant="secondary"
            disabled={!supplierId}
            isLoading={upsert.isPending}
            onClick={() => upsert.mutate({ supplierId, status: 'A_CONTATAR' }, { onSuccess: () => setSupplierId('') })}
          >
            Adicionar
          </Button>
        </div>
      )}
      {canWrite && (suppliers.data ?? []).length === 0 && <p className="text-xs text-muted-foreground">Cadastre um fornecedor na cotação abaixo para poder consultá-lo.</p>}
    </div>
  );
}
