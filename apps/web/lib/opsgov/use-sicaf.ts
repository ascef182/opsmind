'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../api-client';
import { opsgovRoot } from './use-company';
import type { SicafLevelStatus, SicafLevelView, SicafProfile, SicafProfileInput } from './types';

const base = (organizationId: string) => `/organizations/${organizationId}/opsgov/sicaf`;

export function useSicafLevels(organizationId: string) {
  return useQuery({
    queryKey: [...opsgovRoot(organizationId), 'sicaf', 'levels'],
    queryFn: () => apiFetch<SicafLevelView[]>(`${base(organizationId)}/levels`),
    enabled: Boolean(organizationId),
  });
}

// Nível validado muda a prontidão das licitações: invalida o OpsGov inteiro.
export function useUpdateSicafLevel(organizationId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ level, ...body }: { level: number; status: SicafLevelStatus; validUntil?: string | null; notes?: string | null }) =>
      apiFetch<SicafLevelView[]>(`${base(organizationId)}/levels/${level}`, { method: 'PUT', body }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: opsgovRoot(organizationId) }),
  });
}

export function useSicafProfile(organizationId: string, enabled = true) {
  return useQuery({
    queryKey: [...opsgovRoot(organizationId), 'sicaf', 'profile'],
    queryFn: () => apiFetch<SicafProfile>(`${base(organizationId)}/profile`),
    enabled: Boolean(organizationId) && enabled,
  });
}

export function useUpdateSicafProfile(organizationId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: SicafProfileInput) => apiFetch<SicafProfile>(`${base(organizationId)}/profile`, { method: 'PUT', body: input }),
    onSuccess: (data) => queryClient.setQueryData([...opsgovRoot(organizationId), 'sicaf', 'profile'], data),
  });
}
