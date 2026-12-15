'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../api-client';
import { opsgovRoot } from './use-company';
import type { DispensaMarginResult, DispensaQuoteInput, DispensaRadarSettings, DispensaRadarSettingsInput } from './types';

const base = (organizationId: string) => `/organizations/${organizationId}/opsgov/dispensa-radar`;

export function useDispensaRadarSettings(organizationId: string, enabled = true) {
  return useQuery({
    queryKey: [...opsgovRoot(organizationId), 'dispensa-radar'],
    queryFn: () => apiFetch<DispensaRadarSettings>(`${base(organizationId)}/settings`),
    enabled: Boolean(organizationId) && enabled,
  });
}

export function useUpdateDispensaRadarSettings(organizationId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: DispensaRadarSettingsInput) =>
      apiFetch<DispensaRadarSettings>(`${base(organizationId)}/settings`, { method: 'PUT', body: input }),
    onSuccess: (data) => queryClient.setQueryData([...opsgovRoot(organizationId), 'dispensa-radar'], data),
  });
}

export function useEvaluateDispensa(organizationId: string) {
  return useMutation({
    mutationFn: (input: DispensaQuoteInput) =>
      apiFetch<DispensaMarginResult>(`${base(organizationId)}/evaluate`, { method: 'POST', body: input }),
  });
}
