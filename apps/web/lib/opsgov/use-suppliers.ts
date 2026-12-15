'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../api-client';
import { opsgovRoot } from './use-company';
import type { Supplier, SupplierInquiry, SupplierInquiryInput, SupplierQuote, SupplierQuoteInput } from './types';

const base = (organizationId: string) => `/organizations/${organizationId}/opsgov`;
const quotesKey = (organizationId: string, itemId: string) => [...opsgovRoot(organizationId), 'quotes', itemId];

export function useSuppliers(organizationId: string) {
  return useQuery({
    queryKey: [...opsgovRoot(organizationId), 'suppliers'],
    queryFn: () => apiFetch<Supplier[]>(`${base(organizationId)}/suppliers`),
    enabled: Boolean(organizationId),
  });
}

export function useCreateSupplier(organizationId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { name: string; paymentTermDays?: number; website?: string | null }) =>
      apiFetch<Supplier>(`${base(organizationId)}/suppliers`, { method: 'POST', body: input }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: [...opsgovRoot(organizationId), 'suppliers'] }),
  });
}

export function useItemQuotes(organizationId: string, opportunityId: string, itemId: string) {
  return useQuery({
    queryKey: quotesKey(organizationId, itemId),
    queryFn: () => apiFetch<SupplierQuote[]>(`${base(organizationId)}/procurement/${opportunityId}/items/${itemId}/quotes`),
    enabled: Boolean(organizationId && opportunityId && itemId),
  });
}

export function useCreateQuote(organizationId: string, opportunityId: string, itemId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: SupplierQuoteInput) =>
      apiFetch<SupplierQuote>(`${base(organizationId)}/procurement/${opportunityId}/items/${itemId}/quotes`, { method: 'POST', body: input }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: quotesKey(organizationId, itemId) }),
  });
}

export function useRemoveQuote(organizationId: string, opportunityId: string, itemId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (quoteId: string) =>
      apiFetch<void>(`${base(organizationId)}/procurement/${opportunityId}/items/${itemId}/quotes/${quoteId}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: quotesKey(organizationId, itemId) }),
  });
}

const inquiriesKey = (organizationId: string, itemId: string) => [...opsgovRoot(organizationId), 'inquiries', itemId];

export function useItemInquiries(organizationId: string, opportunityId: string, itemId: string) {
  return useQuery({
    queryKey: inquiriesKey(organizationId, itemId),
    queryFn: () => apiFetch<SupplierInquiry[]>(`${base(organizationId)}/procurement/${opportunityId}/items/${itemId}/inquiries`),
    enabled: Boolean(organizationId && opportunityId && itemId),
  });
}

export function useUpsertInquiry(organizationId: string, opportunityId: string, itemId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ supplierId, ...input }: SupplierInquiryInput & { supplierId: string }) =>
      apiFetch<SupplierInquiry>(`${base(organizationId)}/procurement/${opportunityId}/items/${itemId}/inquiries/${supplierId}`, {
        method: 'PUT',
        body: input,
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: inquiriesKey(organizationId, itemId) }),
  });
}

export function useInquiryMessage(organizationId: string, opportunityId: string, itemId: string) {
  return useMutation({
    mutationFn: (supplierId: string) =>
      apiFetch<{ text: string }>(`${base(organizationId)}/procurement/${opportunityId}/items/${itemId}/inquiries/${supplierId}/message`),
  });
}
