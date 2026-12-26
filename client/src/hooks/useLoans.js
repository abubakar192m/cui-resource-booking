import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, unwrap, unwrapPage } from '@/lib/api';
import { equipmentKeys } from './useEquipment';

export const loanKeys = {
  all: ['loans'],
  mine: (status) => ['loans', 'me', status ?? 'all'],
  list: (params) => ['loans', 'all', params],
  forEquipment: (id, status) => ['loans', 'equipment', id, status ?? 'all'],
  pendingCount: ['loans', 'pending-count'],
};

export function useMyLoans(status) {
  return useQuery({
    queryKey: loanKeys.mine(status),
    queryFn: async () => unwrap(await api.get('/loans/me', { params: status ? { status } : {} })),
  });
}

export function useAllLoans(params) {
  return useQuery({
    queryKey: loanKeys.list(params),
    queryFn: async () => {
      const query = Object.fromEntries(Object.entries(params).filter(([, v]) => v));
      return unwrapPage(await api.get('/loans', { params: query }));
    },
    placeholderData: keepPreviousData,
  });
}

export function useEquipmentLoans(equipmentId, status, { enabled = true } = {}) {
  return useQuery({
    queryKey: loanKeys.forEquipment(equipmentId, status),
    queryFn: async () =>
      unwrap(
        await api.get(`/equipment/${equipmentId}/loans`, { params: status ? { status } : {} }),
      ),
    enabled: Boolean(equipmentId) && enabled,
  });
}

export function usePendingCount({ enabled }) {
  return useQuery({
    queryKey: loanKeys.pendingCount,
    queryFn: async () =>
      (await api.get('/loans', { params: { status: 'pending', pageSize: 1 } })).data.meta.total,
    enabled,
  });
}

export function useRequestLoan(equipmentId) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input) => unwrap(await api.post(`/equipment/${equipmentId}/loans`, input)),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: loanKeys.all });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
}

function patchLoanCaches(queryClient, loanId, fn) {
  queryClient.setQueriesData({ queryKey: loanKeys.all }, (old) => {
    if (Array.isArray(old)) return old.map((l) => (l.id === loanId ? fn(l) : l));
    if (old?.items) return { ...old, items: old.items.map((l) => (l.id === loanId ? fn(l) : l)) };
    return old;
  });
}

const ACTION_STATUS = { confirm: 'confirmed', complete: 'completed', cancel: 'cancelled' };

export function useLoanAction() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ loanId, action }) => unwrap(await api.patch(`/loans/${loanId}/${action}`)),
    onMutate: async ({ loanId, action }) => {
      await queryClient.cancelQueries({ queryKey: loanKeys.all });
      const snapshot = queryClient.getQueriesData({ queryKey: loanKeys.all });
      patchLoanCaches(queryClient, loanId, (l) => ({ ...l, status: ACTION_STATUS[action] }));
      return { snapshot };
    },
    onError: (_err, _vars, context) => {
      context?.snapshot.forEach(([key, data]) => queryClient.setQueryData(key, data));
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: loanKeys.all });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['activity'] });
      queryClient.invalidateQueries({ queryKey: equipmentKeys.all, refetchType: 'none' });
    },
  });
}
