import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CalendarDays, ClipboardList, PackageSearch, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { ConfirmDialog, EmptyState, ErrorState, PageHeader } from '@/components/common';
import { EquipmentImage } from '@/components/equipment/EquipmentImage';
import { LoanStatusBadge } from '@/components/loans/LoanStatusBadge';
import { LoanTimeline } from '@/components/loans/LoanTimeline';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/misc';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useLoanAction, useMyLoans } from '@/hooks/useLoans';
import { getErrorMessage } from '@/lib/api';
import { formatDate, timeAgo } from '@/lib/utils';

const TABS = ['all', 'pending', 'confirmed', 'completed', 'cancelled'];

export function LoanCard({ loan, onCancel }) {
  const cancellable = loan.status === 'pending' || loan.status === 'confirmed';
  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
    >
      <Card className="p-5">
        <div className="flex flex-col gap-5 md:flex-row md:items-center">
          <Link
            to={`/loans/${loan.id}`}
            className="flex min-w-0 flex-1 items-center gap-4 rounded-xl"
          >
            <EquipmentImage
              src={loan.equipment?.imageUrl}
              category={loan.equipment?.category}
              name={loan.equipment?.name}
              className="h-14 w-14 shrink-0 rounded-xl"
              iconClassName="h-6 w-6"
            />
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="truncate font-semibold hover:text-primary">{loan.equipment?.name}</p>
                <LoanStatusBadge status={loan.status} />
              </div>
              <p className="text-sm text-muted-foreground">
                {loan.quantity} unit{loan.quantity === 1 ? '' : 's'} · requested{' '}
                {timeAgo(loan.createdAt)}
              </p>
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <CalendarDays className="h-3.5 w-3.5" aria-hidden />
                {formatDate(loan.startDate)} → {formatDate(loan.endDate)}
              </p>
            </div>
          </Link>
          <div className="w-full md:w-72">
            <LoanTimeline status={loan.status} />
          </div>
          <div className="md:w-28 md:text-right">
            {cancellable && onCancel && (
              <Button variant="outline" size="sm" onClick={() => onCancel(loan)}>
                <X /> Cancel
              </Button>
            )}
          </div>
        </div>
      </Card>
    </motion.div>
  );
}

export default function MyLoans() {
  const [tab, setTab] = useState('all');
  const [toCancel, setToCancel] = useState(null);
  const { data: loans, isLoading, error, refetch } = useMyLoans(tab === 'all' ? undefined : tab);
  const action = useLoanAction();

  const cancel = () => {
    const loan = toCancel;
    setToCancel(null);
    action.mutate(
      { loanId: loan.id, action: 'cancel' },
      {
        onSuccess: () =>
          toast.success(`Loan for ${loan.equipment?.name} cancelled — units released`),
        onError: (err) => toast.error(getErrorMessage(err, 'Could not cancel this loan')),
      },
    );
  };

  return (
    <div>
      <PageHeader
        title="My loans"
        description="Track your requests — status changes appear here instantly."
        actions={
          <Button asChild>
            <Link to="/catalogue">
              <PackageSearch /> Browse equipment
            </Link>
          </Button>
        }
      />
      <Tabs value={tab} onValueChange={setTab} className="mb-5">
        <TabsList>
          {TABS.map((t) => (
            <TabsTrigger key={t} value={t} className="capitalize">
              {t}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      {error ? (
        <ErrorState error={error} onRetry={refetch} />
      ) : isLoading ? (
        <div className="space-y-4">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-28" />
          ))}
        </div>
      ) : loans.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title={tab === 'all' ? 'No loans yet' : `No ${tab} loans`}
          description={
            tab === 'all'
              ? 'Find equipment in the catalogue and request a loan in a few clicks.'
              : 'Loans with this status will appear here.'
          }
          action={
            tab === 'all' && (
              <Button asChild>
                <Link to="/catalogue">Browse the catalogue</Link>
              </Button>
            )
          }
        />
      ) : (
        <div className="space-y-4">
          <AnimatePresence initial={false}>
            {loans.map((loan) => (
              <LoanCard key={loan.id} loan={loan} onCancel={setToCancel} />
            ))}
          </AnimatePresence>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(toCancel)}
        onOpenChange={(open) => !open && setToCancel(null)}
        title="Cancel this loan?"
        description={
          toCancel &&
          `${toCancel.quantity} × ${toCancel.equipment?.name} will be released for other students. This cannot be undone.`
        }
        confirmLabel="Cancel loan"
        variant="destructive"
        onConfirm={cancel}
      />
    </div>
  );
}
