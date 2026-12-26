import { useState } from 'react';
import { Check, PackageCheck, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ConfirmDialog } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/misc';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { formatDate, timeAgo } from '@/lib/utils';
import { LoanStatusBadge } from './LoanStatusBadge';

export const LOAN_ACTIONS = {
  confirm: {
    label: 'Confirm',
    past: 'confirmed',
    icon: Check,
    allowedFrom: ['pending'],
    variant: 'default',
    title: 'Confirm this loan?',
    description: 'The student will be notified that their request was approved.',
  },
  complete: {
    label: 'Complete',
    past: 'completed',
    icon: PackageCheck,
    allowedFrom: ['confirmed'],
    variant: 'success',
    title: 'Mark as returned?',
    description: 'The units go back into stock immediately.',
  },
  cancel: {
    label: 'Cancel',
    past: 'cancelled',
    icon: X,
    allowedFrom: ['pending', 'confirmed'],
    variant: 'destructive',
    title: 'Cancel this loan?',
    description: 'Reserved units are released back into stock. This cannot be undone.',
  },
};

export function LoanTable({ loans, isLoading, onAction, showEquipment = true, pendingId }) {
  const [dialog, setDialog] = useState(null);

  if (isLoading) {
    return (
      <div className="space-y-2 p-4">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-12" />
        ))}
      </div>
    );
  }

  const action = dialog && LOAN_ACTIONS[dialog.action];

  return (
    <>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Student</TableHead>
            {showEquipment && <TableHead>Equipment</TableHead>}
            <TableHead className="text-right">Qty</TableHead>
            <TableHead>Dates</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Requested</TableHead>
            <TableHead className="text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {loans.map((loan) => (
            <TableRow key={loan.id} className={pendingId === loan.id ? 'opacity-60' : undefined}>
              <TableCell>
                <div className="font-medium">{loan.user?.name}</div>
                <div className="text-xs text-muted-foreground">{loan.user?.email}</div>
              </TableCell>
              {showEquipment && (
                <TableCell>
                  <Link
                    to={`/equipment/${loan.equipmentId}`}
                    className="font-medium hover:text-primary hover:underline"
                  >
                    {loan.equipment?.name}
                  </Link>
                </TableCell>
              )}
              <TableCell className="text-right tabular-nums">{loan.quantity}</TableCell>
              <TableCell className="whitespace-nowrap text-muted-foreground">
                {formatDate(loan.startDate)} → {formatDate(loan.endDate)}
              </TableCell>
              <TableCell>
                <LoanStatusBadge status={loan.status} />
              </TableCell>
              <TableCell className="whitespace-nowrap text-muted-foreground">
                {timeAgo(loan.createdAt)}
              </TableCell>
              <TableCell>
                <div className="flex justify-end gap-1.5">
                  {Object.entries(LOAN_ACTIONS).map(([key, a]) => {
                    const Icon = a.icon;
                    const enabled = a.allowedFrom.includes(loan.status);
                    return (
                      <Button
                        key={key}
                        size="sm"
                        variant={enabled ? (key === 'cancel' ? 'outline' : a.variant) : 'ghost'}
                        disabled={!enabled || pendingId === loan.id}
                        onClick={() => setDialog({ loan, action: key })}
                        aria-label={`${a.label} loan of ${loan.equipment?.name ?? 'equipment'} for ${loan.user?.name}`}
                        className={!enabled ? 'opacity-30' : undefined}
                      >
                        <Icon /> <span className="hidden xl:inline">{a.label}</span>
                      </Button>
                    );
                  })}
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <ConfirmDialog
        open={Boolean(dialog)}
        onOpenChange={(open) => !open && setDialog(null)}
        title={action?.title}
        description={
          dialog &&
          `${dialog.loan.user?.name} · ${dialog.loan.quantity} × ${dialog.loan.equipment?.name ?? 'equipment'}. ${action.description}`
        }
        confirmLabel={action?.label}
        variant={action?.variant}
        onConfirm={() => {
          onAction(dialog.loan, dialog.action);
          setDialog(null);
        }}
      />
    </>
  );
}
