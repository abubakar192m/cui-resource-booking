import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, unwrap, unwrapPage } from '@/lib/api';

export function useDashboardStats() {
  return useQuery({
    queryKey: ['dashboard'],
    queryFn: async () => unwrap(await api.get('/dashboard/stats')),
  });
}

export function useActivity(page, pageSize = 20) {
  return useQuery({
    queryKey: ['activity', page, pageSize],
    queryFn: async () => unwrapPage(await api.get('/activity', { params: { page, pageSize } })),
    placeholderData: keepPreviousData,
  });
}

export function useUsers(params) {
  return useQuery({
    queryKey: ['users', params],
    queryFn: async () => {
      const query = Object.fromEntries(Object.entries(params).filter(([, v]) => v));
      return unwrap(await api.get('/users', { params: query }));
    },
    placeholderData: keepPreviousData,
  });
}

export function useChangeRole() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, role }) => unwrap(await api.patch(`/users/${id}/role`, { role })),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users'] });
      queryClient.invalidateQueries({ queryKey: ['activity'] });
    },
  });
}
