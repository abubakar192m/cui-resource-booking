import { useState } from 'react';
import { ArrowLeft, ClipboardList } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { EmptyState, ErrorState, PageHeader } from '@/components/common';
import { StockBar } from '@/components/equipment/StockBar';
import { LOAN_ACTIONS, LoanTable } from '@/components/loans/LoanTable';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useEquipment } from '@/hooks/useEquipment';
import { useEquipmentLoans, useLoanAction } from '@/hooks/useLoans';
import { getErrorMessage } from '@/lib/api';
import NotFound from '../NotFound';

const STATUSES = ['all', 'pending', 'confirmed', 'completed', 'cancelled'];

export default function EquipmentLoans() {
  const { id } = useParams();
  const [status, setStatus] = useState('all');
  const { data: equipment, error: eqError } = useEquipment(id);
  const {
    data: loans,
    isLoading,
    error,
    refetch,
  } = useEquipmentLoans(id, status === 'all' ? undefined : status);
  const action = useLoanAction();

  if (eqError?.response?.status === 404 || error?.response?.status === 404) {
    return <NotFound title="Equipment not found" />;
  }

  return (
    <div>
      <Button variant="ghost" size="sm" asChild className="-ml-2 mb-4">
        <Link to="/staff/equipment">
          <ArrowLeft /> Manage equipment
        </Link>
      </Button>
      <PageHeader
        title={equipment ? `Loans · ${equipment.name}` : 'Loans'}
        description={
          <span className="font-mono text-xs">GET /api/equipment/{id.slice(0, 8)}…/loans</span>
        }
        actions={
          equipment && (
            <Card className="w-64 p-3">
              <StockBar
                available={equipment.availableQuantity}
                total={equipment.totalQuantity}
                equipmentId={equipment.id}
              />
            </Card>
          )
        }
      />
      <Tabs value={status} onValueChange={setStatus} className="mb-5">
        <TabsList>
          {STATUSES.map((s) => (
            <TabsTrigger key={s} value={s} className="capitalize">
              {s}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      {error ? (
        <ErrorState error={error} onRetry={refetch} />
      ) : !isLoading && loans.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title="No loans"
          description="Nothing matches this filter yet."
        />
      ) : (
        <Card className="overflow-hidden">
          <LoanTable
            loans={loans ?? []}
            isLoading={isLoading}
            showEquipment={false}
            pendingId={action.isPending ? action.variables?.loanId : null}
            onAction={(loan, key) =>
              action.mutate(
                { loanId: loan.id, action: key },
                {
                  onSuccess: () => toast.success(`Loan ${LOAN_ACTIONS[key].past}`),
                  onError: (err) => toast.error(getErrorMessage(err)),
                },
              )
            }
          />
        </Card>
      )}
    </div>
  );
}
