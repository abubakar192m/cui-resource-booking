import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, unwrap, unwrapPage } from '@/lib/api';

export const equipmentKeys = {
  all: ['equipment'],
  lists: ['equipment', 'list'],
  list: (params) => ['equipment', 'list', params],
  detail: (id) => ['equipment', 'detail', id],
  categories: ['equipment', 'categories'],
};

const cleanParams = (params) =>
  Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== '' && v !== undefined && v !== false),
  );

export function useEquipmentList(params) {
  return useQuery({
    queryKey: equipmentKeys.list(params),
    queryFn: async () => unwrapPage(await api.get('/equipment', { params: cleanParams(params) })),
    placeholderData: keepPreviousData,
  });
}

export function useEquipment(id) {
  return useQuery({
    queryKey: equipmentKeys.detail(id),
    queryFn: async () => unwrap(await api.get(`/equipment/${id}`)),
    enabled: Boolean(id),
  });
}

export function useCategories() {
  return useQuery({
    queryKey: equipmentKeys.categories,
    queryFn: async () => unwrap(await api.get('/equipment/categories')),
    staleTime: 5 * 60_000,
  });
}

function useEquipmentMutation(mutationFn) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: equipmentKeys.all });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });
}

export const useCreateEquipment = () =>
  useEquipmentMutation(async (input) => unwrap(await api.post('/equipment', input)));

export const useUpdateEquipment = () =>
  useEquipmentMutation(async ({ id, ...input }) =>
    unwrap(await api.put(`/equipment/${id}`, input)),
  );

export const useDeactivateEquipment = () =>
  useEquipmentMutation(async (id) => api.delete(`/equipment/${id}`));
