import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useAuth } from '@/context/AuthContext';
import { useSocket } from '@/context/SocketContext';
import { pulseBus } from '@/lib/pulseBus';
import { equipmentKeys } from './useEquipment';
import { loanKeys } from './useLoans';

const STATUS_MESSAGES = {
  confirmed: (name) => `Your loan for ${name} was confirmed ✅`,
  completed: (name) => `Your loan for ${name} was marked as returned 📦`,
  cancelled: (name) => `Your loan for ${name} was cancelled`,
};

export function useRealtime() {
  const { socket } = useSocket();
  const { user, isStaff } = useAuth();
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!socket || !user) return undefined;

    const onAvailability = ({ equipmentId, availableQuantity, totalQuantity }) => {
      const patch = (item) =>
        item.id === equipmentId ? { ...item, availableQuantity, totalQuantity } : item;
      queryClient.setQueriesData({ queryKey: equipmentKeys.lists }, (old) =>
        old?.items ? { ...old, items: old.items.map(patch) } : old,
      );
      queryClient.setQueryData(equipmentKeys.detail(equipmentId), (old) =>
        old ? patch(old) : old,
      );
      if (isStaff) queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      pulseBus.emit(equipmentId);
    };

    const onLoanUpdated = ({ status, equipmentName }) => {
      queryClient.invalidateQueries({ queryKey: loanKeys.all });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['activity'] });
      if (!isStaff) {
        const message = STATUS_MESSAGES[status]?.(equipmentName);
        if (message) {
          (status === 'cancelled' ? toast.warning : toast.success)(message);
        }
      }
    };

    const onLoanCreated = (loan) => {
      queryClient.invalidateQueries({ queryKey: loanKeys.all });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['activity'] });
      if (isStaff) {
        toast.info(
          `New loan request: ${loan.user?.name ?? 'A student'} wants ${loan.quantity} × ${loan.equipment?.name}`,
          {
            description: 'Review it in All Loans',
          },
        );
      }
    };

    const onEquipmentChanged = () => {
      queryClient.invalidateQueries({ queryKey: equipmentKeys.lists });
      queryClient.invalidateQueries({ queryKey: equipmentKeys.categories });
    };

    socket.on('availability:changed', onAvailability);
    socket.on('loan:updated', onLoanUpdated);
    socket.on('loan:created', onLoanCreated);
    socket.on('equipment:changed', onEquipmentChanged);
    return () => {
      socket.off('availability:changed', onAvailability);
      socket.off('loan:updated', onLoanUpdated);
      socket.off('loan:created', onLoanCreated);
      socket.off('equipment:changed', onEquipmentChanged);
    };
  }, [socket, user, isStaff, queryClient]);
}

export function usePulse(equipmentId) {
  const [count, setCount] = useState(0);
  useEffect(
    () =>
      pulseBus.subscribe((id) => {
        if (id === equipmentId) setCount((n) => n + 1);
      }),
    [equipmentId],
  );
  return count;
}
