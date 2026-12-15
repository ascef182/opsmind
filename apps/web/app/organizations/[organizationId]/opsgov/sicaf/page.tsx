'use client';

import { useState } from 'react';
import { useParams } from 'next/navigation';
import { CheckCircle2, Circle, CircleDot } from 'lucide-react';
import { useCurrentMembership } from '@/lib/memberships/use-memberships';
import { useSicafLevels, useSicafProfile, useUpdateSicafLevel, useUpdateSicafProfile } from '@/lib/opsgov/use-sicaf';
import {
  CERTIFICATE_TYPE_LABELS,
  OPSGOV_CONVERT_ROLES,
  OPSGOV_FINANCE_ROLES,
  SICAF_STATUS_LABELS,
  type SicafLevelStatus,
  type SicafLevelView,
  type SicafProfile,
} from '@/lib/opsgov/types';
import { fmtDate } from '@/lib/finance/format';
import { ApiError } from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import { Card, FormError } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { Field } from '@/components/finance/finance-ui';
import { cn } from '@/lib/utils';

const errorText = (e: unknown, fallback: string) => (e instanceof ApiError || e instanceof Error ? e.message : fallback);
const digits = (v: string) => v.replace(/\D/g, '');

function StatusIcon({ status }: { status: SicafLevelStatus }) {
  if (status === 'VALIDADO') return <CheckCircle2 className="size-5 text-positive-500" aria-hidden />;
  if (status === 'EM_ANDAMENTO') return <CircleDot className="size-5 text-accent-500" aria-hidden />;
  return <Circle className="size-5 text-muted-foreground" aria-hidden />;
}

function LevelCard({ organizationId, l, canEdit }: { organizationId: string; l: SicafLevelView; canEdit: boolean }) {
  const update = useUpdateSicafLevel(organizationId);
  const [status, setStatus] = useState<SicafLevelStatus>(l.status);
  const [validUntil, setValidUntil] = useState(l.validUntil ?? '');
  const [error, setError] = useState<string | null>(null);
  const dirty = status !== l.status || validUntil !== (l.validUntil ?? '');

  function save() {
    setError(null);
    if (status === 'VALIDADO' && !validUntil) return setError('Informe a validade que aparece no SICAF.');
    update.mutate(
      { level: l.level, status, validUntil: validUntil || null },
      { onError: (e) => setError(errorText(e, 'Não foi possível salvar.')) },
    );
  }

  return (
    <li className="flex flex-col gap-3 py-4">
      <div className="flex items-start gap-3">
        <StatusIcon status={l.status} />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <p className="text-sm font-medium">
            Nível {l.level} · {l.title}
          </p>
          <p className="text-sm text-muted-foreground">{l.summary}</p>
          <ul className="flex list-disc flex-col gap-0.5 pl-5 text-sm">
            {l.documents.map((d) => (
              <li key={d}>{d}</li>
            ))}
          </ul>
          {l.certificateTypes.length > 0 && (
            <p className="text-xs text-muted-foreground">
              Validado, atende no checklist das licitações: {l.certificateTypes.map((t) => CERTIFICATE_TYPE_LABELS[t]).join(', ')}.
            </p>
          )}
          {l.meiNotes && <p className="text-xs text-muted-foreground">MEI: {l.meiNotes}</p>}
        </div>
        <span className={cn('shrink-0 text-xs', l.status === 'VALIDADO' ? 'text-positive-500' : 'text-muted-foreground')}>
          {SICAF_STATUS_LABELS[l.status]}
          {l.validUntil && <span className="block">até {fmtDate(l.validUntil)}</span>}
        </span>
      </div>
      {canEdit && (
        <div className="flex flex-wrap items-end gap-3 pl-8">
          <Field label="Situação">
            <Select value={status} onChange={(e) => setStatus(e.target.value as SicafLevelStatus)}>
              {(Object.keys(SICAF_STATUS_LABELS) as SicafLevelStatus[]).map((s) => (
                <option key={s} value={s}>
                  {SICAF_STATUS_LABELS[s]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Válido até (como no SICAF)">
            <Input type="date" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} />
          </Field>
          <Button size="sm" variant="secondary" disabled={!dirty} isLoading={update.isPending} onClick={save}>
            Salvar
          </Button>
          <FormError message={error} />
        </div>
      )}
    </li>
  );
}

type ProfileForm = Record<Exclude<keyof SicafProfile, 'updatedAt' | 'supplyLines' | 'supplyKind'>, string> & {
  supplyLines: string;
  supplyKind: SicafProfile['supplyKind'];
};

const TEXT_FIELDS: Array<{ key: keyof ProfileForm; label: string; digitsOnly?: boolean; type?: string }> = [
  { key: 'contactName', label: 'Contato principal: nome' },
  { key: 'contactEmail', label: 'Contato principal: e-mail', type: 'email' },
  { key: 'contactPhone', label: 'Contato principal: telefone com DDD', digitsOnly: true },
  { key: 'cep', label: 'CEP do endereço', digitsOnly: true },
  { key: 'legalRepName', label: 'Responsável legal: nome' },
  { key: 'legalRepCpf', label: 'Responsável legal: CPF', digitsOnly: true },
  { key: 'registrantName', label: 'Responsável pelo cadastro: nome' },
  { key: 'registrantCpf', label: 'Responsável pelo cadastro: CPF', digitsOnly: true },
  { key: 'registrantEmail', label: 'Responsável pelo cadastro: e-mail', type: 'email' },
  { key: 'bankName', label: 'Banco' },
  { key: 'bankAgency', label: 'Agência' },
  { key: 'bankAccount', label: 'Conta PJ' },
];

function toForm(p: SicafProfile): ProfileForm {
  const form = { supplyKind: p.supplyKind, supplyLines: p.supplyLines.join('\n') } as ProfileForm;
  for (const { key } of TEXT_FIELDS) (form as Record<string, string>)[key] = (p[key as keyof SicafProfile] as string | null) ?? '';
  return form;
}

function ProfileCard({ organizationId, profile, canEdit }: { organizationId: string; profile: SicafProfile; canEdit: boolean }) {
  const update = useUpdateSicafProfile(organizationId);
  const [form, setForm] = useState<ProfileForm>(() => toForm(profile));
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const set = (key: keyof ProfileForm, value: string) => {
    setSaved(false);
    setForm((f) => ({ ...f, [key]: value }));
  };

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    const body: Record<string, unknown> = {
      supplyKind: form.supplyKind,
      supplyLines: form.supplyLines.split('\n').map((l) => l.trim()).filter(Boolean),
    };
    for (const { key, digitsOnly } of TEXT_FIELDS) {
      const raw = form[key].trim();
      body[key] = raw ? (digitsOnly ? digits(raw) : raw) : null;
    }
    update.mutate(body, {
      onSuccess: () => setSaved(true),
      onError: (e) => setError(errorText(e, 'Confira CPF (11 dígitos), CEP (8), telefone e e-mails.')),
    });
  }

  return (
    <Card className="flex flex-col gap-3 p-5">
      <div className="flex flex-col gap-0.5">
        <h2 className="text-h3">Ficha do credenciamento</h2>
        <p className="text-xs text-muted-foreground">
          O que o nível 1 pede, para copiar no SICAF. CNPJ, razão social e endereço vêm da aba Empresa. Estes dados ficam só no seu banco.
        </p>
      </div>
      <form onSubmit={submit} className="flex flex-col gap-3">
        <fieldset disabled={!canEdit} className="grid gap-3 md:grid-cols-3">
          {TEXT_FIELDS.map(({ key, label, type }) => (
            <Field key={key} label={label}>
              <Input type={type ?? 'text'} value={form[key]} onChange={(e) => set(key, e.target.value)} />
            </Field>
          ))}
          <Field label="Fornece">
            <Select value={form.supplyKind} onChange={(e) => set('supplyKind', e.target.value)}>
              <option value="MATERIAL">Material</option>
              <option value="SERVICO">Serviço</option>
              <option value="AMBOS">Material e serviço</option>
            </Select>
          </Field>
          <div className="md:col-span-2">
            <Field label="Linhas de fornecimento (uma por linha)">
              <Textarea rows={4} value={form.supplyLines} onChange={(e) => set('supplyLines', e.target.value)} />
            </Field>
          </div>
        </fieldset>
        <FormError message={error} />
        {canEdit && (
          <div className="flex items-center gap-3">
            <Button type="submit" size="sm" variant="secondary" isLoading={update.isPending}>
              Salvar ficha
            </Button>
            {saved && <span className="text-xs text-positive-500">Salvo.</span>}
          </div>
        )}
      </form>
    </Card>
  );
}

export default function SicafPage() {
  const { organizationId } = useParams<{ organizationId: string }>();
  const { membership } = useCurrentMembership(organizationId);
  const seesProfile = Boolean(membership && OPSGOV_FINANCE_ROLES.includes(membership.role));
  const canEdit = Boolean(membership && OPSGOV_CONVERT_ROLES.includes(membership.role));
  const levels = useSicafLevels(organizationId);
  const profile = useSicafProfile(organizationId, seesProfile);
  const done = (levels.data ?? []).filter((l) => l.status === 'VALIDADO').length;

  return (
    <div className="flex flex-col gap-6">
      <Card className="flex flex-col gap-1 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-h3">Níveis do SICAF</h2>
          {levels.data && <span className="text-sm tabular-nums text-muted-foreground">{done} de 6 validados</span>}
        </div>
        <p className="text-sm text-muted-foreground">
          Certidões federais agora são só pela internet. Para quem está no SICAF, a CND federal é obtida automaticamente quando o CNPJ e o
          CPF estão regulares e ativos na Receita. A certidão positiva com efeito de negativa (CPEN) emitida por decisão judicial é o
          fornecedor quem inclui no sistema.
        </p>
        {levels.isLoading ? (
          <Skeleton className="mt-3 h-64 w-full" />
        ) : (
          <ul className="flex flex-col divide-y divide-border">
            {(levels.data ?? []).map((l) => (
              <LevelCard key={`${l.level}-${l.status}-${l.validUntil}`} organizationId={organizationId} l={l} canEdit={canEdit} />
            ))}
          </ul>
        )}
      </Card>
      {seesProfile &&
        (profile.data ? (
          <ProfileCard key={profile.data.updatedAt ?? 'novo'} organizationId={organizationId} profile={profile.data} canEdit={canEdit} />
        ) : (
          <Skeleton className="h-64 w-full" />
        ))}
    </div>
  );
}
