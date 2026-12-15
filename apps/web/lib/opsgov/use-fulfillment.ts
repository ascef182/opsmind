'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../api-client';
import { opsgovRoot } from './use-company';
import type { FulfillmentInput, FulfillmentView } from './types';

const path = (organizationId: string, opportunityId: string) =>
  `/organizations/${organizationId}/opsgov/procurement/${opportunityId}/fulfillment`;
const key = (organizationId: string, opportunityId: string) => [...opsgovRoot(organizationId), 'fulfillment', opportunityId];

export function useFulfillment(organizationId: string, opportunityId: string, enabled = true) {
  return useQuery({
    queryKey: key(organizationId, opportunityId),
    queryFn: () => apiFetch<FulfillmentView>(path(organizationId, opportunityId)),
    enabled: Boolean(organizationId && opportunityId) && enabled,
  });
}

export function useRecordFulfillment(organizationId: string, opportunityId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: FulfillmentInput) => apiFetch<FulfillmentView>(path(organizationId, opportunityId), { method: 'POST', body: input }),
    onSuccess: (data) => queryClient.setQueryData(key(organizationId, opportunityId), data),
  });
}
