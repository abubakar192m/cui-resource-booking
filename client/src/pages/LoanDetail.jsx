import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, CalendarDays, Package, User } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { ConfirmDialog, ErrorState } from '@/components/common';
import { EquipmentImage } from '@/components/equipment/EquipmentImage';
import { LOAN_ACTIONS } from '@/components/loans/LoanTable';
import { LoanStatusBadge } from '@/components/loans/LoanStatusBadge';
import { LoanTimeline } from '@/components/loans/LoanTimeline';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/misc';
import { useAuth } from '@/context/AuthContext';
import { useLoanAction } from '@/hooks/useLoans';
import { api, getErrorMessage, unwrap } from '@/lib/api';
import { formatDate, formatDateTime } from '@/lib/utils';
import NotFound from './NotFound';

export default function LoanDetail() {
  const { id } = useParams();
  const { isStaff } = useAuth();
  const [pending, setPending] = useState(null);
  const action = useLoanAction();
  const {
    data: loan,
    isLoading,
    error,
    refetch,
  } = useQuery({
    queryKey: ['loans', 'detail', id],
    queryFn: async () => unwrap(await api.get(`/loans/${id}`)),
  });

  if (error?.response?.status === 404) {
    return <NotFound title="Loan not found" message="This loan doesn’t exist or isn’t yours." />;
  }
  if (error) return <ErrorState error={error} onRetry={refetch} />;
  if (isLoading) return <Skeleton className="h-96" />;

  const available = Object.entries(LOAN_ACTIONS).filter(
    ([key, a]) => a.allowedFrom.includes(loan.status) && (isStaff || key === 'cancel'),
  );
  const current = pending && LOAN_ACTIONS[pending];

  return (
    <div className="mx-auto max-w-3xl">
      <Button variant="ghost" size="sm" asChild className="-ml-2 mb-4">
        <Link to={isStaff ? '/staff/loans' : '/my-loans'}>
          <ArrowLeft /> Back to loans
        </Link>
      </Button>
      <Card>
        <CardHeader className="flex-row items-center gap-4 space-y-0">
          <EquipmentImage
            src={loan.equipment?.imageUrl}
            category={loan.equipment?.category}
            name={loan.equipment?.name}
            className="h-16 w-16 shrink-0 rounded-2xl"
            iconClassName="h-7 w-7"
          />
          <div className="flex-1 space-y-1">
            <CardTitle className="text-xl">{loan.equipment?.name}</CardTitle>
            <LoanStatusBadge status={loan.status} />
          </div>
        </CardHeader>
        <CardContent className="space-y-6">
          <LoanTimeline status={loan.status} />
          <dl className="grid gap-4 sm:grid-cols-2">
            {[
              [Package, 'Quantity', `${loan.quantity} unit${loan.quantity === 1 ? '' : 's'}`],
              [
                CalendarDays,
                'Loan period',
                `${formatDate(loan.startDate)} → ${formatDate(loan.endDate)}`,
              ],
              [User, 'Student', loan.user ? `${loan.user.name} (${loan.user.email})` : '—'],
              [CalendarDays, 'Requested', formatDateTime(loan.createdAt)],
            ].map(([Icon, label, value]) => (
              <div key={label} className="flex gap-3 rounded-xl bg-muted/50 p-3">
                <Icon className="mt-0.5 h-4 w-4 text-muted-foreground" aria-hidden />
                <div>
                  <dt className="text-xs text-muted-foreground">{label}</dt>
                  <dd className="text-sm font-medium">{value}</dd>
                </div>
              </div>
            ))}
          </dl>
          {loan.purpose && (
            <div>
              <p className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Purpose
              </p>
              <p className="text-sm">{loan.purpose}</p>
            </div>
          )}
          {available.length > 0 && (
            <div className="flex flex-wrap gap-2 border-t pt-5">
              {available.map(([key, a]) => {
                const Icon = a.icon;
                return (
                  <Button
                    key={key}
                    variant={key === 'cancel' ? 'outline' : a.variant}
                    onClick={() => setPending(key)}
                    disabled={action.isPending}
                  >
                    <Icon /> {a.label}
                  </Button>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
      <ConfirmDialog
        open={Boolean(pending)}
        onOpenChange={(open) => !open && setPending(null)}
        title={current?.title}
        description={current?.description}
        confirmLabel={current?.label}
        variant={current?.variant}
        onConfirm={() => {
          const key = pending;
          setPending(null);
          action.mutate(
            { loanId: loan.id, action: key },
            {
              onSuccess: () => {
                toast.success('Loan updated');
                refetch();
              },
              onError: (err) => toast.error(getErrorMessage(err)),
            },
          );
        }}
      />
    </div>
  );
}
