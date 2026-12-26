import { useEffect, useState } from 'react';
import { ClipboardList, Search } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { EmptyState, ErrorState, PageHeader, Pagination } from '@/components/common';
import { LOAN_ACTIONS, LoanTable } from '@/components/loans/LoanTable';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useAllLoans, useLoanAction } from '@/hooks/useLoans';
import { getErrorMessage } from '@/lib/api';

const STATUSES = ['all', 'pending', 'confirmed', 'completed', 'cancelled'];

export default function AllLoans() {
  const [searchParams, setSearchParams] = useSearchParams();
  const status = searchParams.get('status') ?? 'all';
  const page = Number(searchParams.get('page') ?? 1);
  const [searchInput, setSearchInput] = useState(searchParams.get('search') ?? '');
  const search = searchParams.get('search') ?? '';

  const update = (changes) => {
    const next = new URLSearchParams(searchParams);
    for (const [k, v] of Object.entries(changes)) {
      if (!v || v === 'all' || (k === 'page' && v === 1)) next.delete(k);
      else next.set(k, String(v));
    }
    setSearchParams(next, { replace: true });
  };

  useEffect(() => {
    const t = setTimeout(() => {
      if (searchInput.trim() !== search) update({ search: searchInput.trim(), page: 1 });
    }, 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only react to typing
  }, [searchInput]);

  const { data, isLoading, error, refetch } = useAllLoans({
    status: status === 'all' ? '' : status,
    search,
    page,
    pageSize: 15,
  });
  const action = useLoanAction();

  const onAction = (loan, key) =>
    action.mutate(
      { loanId: loan.id, action: key },
      {
        onSuccess: () =>
          toast.success(
            `${loan.user?.name}'s loan for ${loan.equipment?.name} ${LOAN_ACTIONS[key].past}`,
          ),
        onError: (err) => toast.error(getErrorMessage(err, 'Action failed — changes rolled back')),
      },
    );

  return (
    <div>
      <PageHeader
        title="All loans"
        description="Approve, complete or cancel student loan requests."
      />
      <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <Tabs value={status} onValueChange={(v) => update({ status: v, page: 1 })}>
          <TabsList>
            {STATUSES.map((s) => (
              <TabsTrigger key={s} value={s} className="capitalize">
                {s}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <div className="relative lg:w-80">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search student or equipment…"
            className="pl-9"
            aria-label="Search loans"
          />
        </div>
      </div>

      {error ? (
        <ErrorState error={error} onRetry={refetch} />
      ) : !isLoading && data.items.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title="No loans found"
          description={
            search ? 'Try a different search.' : 'Loans matching this filter will appear here.'
          }
        />
      ) : (
        <>
          <Card className="overflow-hidden">
            <LoanTable
              loans={data?.items ?? []}
              isLoading={isLoading}
              onAction={onAction}
              pendingId={action.isPending ? action.variables?.loanId : null}
            />
          </Card>
          <Pagination
            page={page}
            totalPages={data?.meta.totalPages}
            onChange={(p) => update({ page: p })}
          />
        </>
      )}
    </div>
  );
}
