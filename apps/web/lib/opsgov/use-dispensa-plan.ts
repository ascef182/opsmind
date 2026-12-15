'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../api-client';
import { opsgovRoot } from './use-company';
import type { DeliveryPlan, EditalReading, EditalTriage, OpportunityDetail, PncpDocument } from './types';

const base = (organizationId: string, opportunityId: string) => `/organizations/${organizationId}/opsgov/procurement/${opportunityId}`;

export function usePncpDocuments(organizationId: string, opportunityId: string, enabled: boolean) {
  return useQuery({
    queryKey: [...opsgovRoot(organizationId), 'procurement', opportunityId, 'documents'],
    queryFn: () => apiFetch<PncpDocument[]>(`${base(organizationId, opportunityId)}/documents`),
    enabled: Boolean(organizationId && opportunityId) && enabled,
    retry: false,
    staleTime: 5 * 60_000,
  });
}

export function useUpdateDeliveryPlan(organizationId: string, opportunityId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Partial<{ [K in keyof DeliveryPlan as K]: DeliveryPlan[K] }>) =>
      apiFetch<OpportunityDetail>(`${base(organizationId, opportunityId)}/delivery-plan`, { method: 'PUT', body: input }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: opsgovRoot(organizationId) }),
  });
}

export function useApplyStandardChecklist(organizationId: string, opportunityId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => apiFetch<OpportunityDetail>(`${base(organizationId, opportunityId)}/standard-checklist`, { method: 'POST', body: {} }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: opsgovRoot(organizationId) }),
  });
}

export function useReadEdital(organizationId: string, opportunityId: string) {
  return useMutation({
    mutationFn: () => apiFetch<EditalReading>(`${base(organizationId, opportunityId)}/read-edital`, { method: 'POST', body: {} }),
  });
}

export function useTriageEdital(organizationId: string, opportunityId: string) {
  return useMutation({
    mutationFn: () => apiFetch<EditalTriage>(`${base(organizationId, opportunityId)}/triage-edital`, { method: 'POST', body: {} }),
  });
}
