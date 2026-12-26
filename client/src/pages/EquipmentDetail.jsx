import { useState } from 'react';
import { ArrowLeft, ClipboardList, ExternalLink, Layers, MapPin, Pencil } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { EmptyState, ErrorState } from '@/components/common';
import { EquipmentForm } from '@/components/equipment/EquipmentForm';
import { EquipmentImage } from '@/components/equipment/EquipmentImage';
import { StockBar } from '@/components/equipment/StockBar';
import { LOAN_ACTIONS, LoanTable } from '@/components/loans/LoanTable';
import { RequestLoanForm } from '@/components/loans/RequestLoanForm';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/misc';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useAuth } from '@/context/AuthContext';
import { useCategories, useEquipment } from '@/hooks/useEquipment';
import { useEquipmentLoans, useLoanAction } from '@/hooks/useLoans';
import { getErrorMessage } from '@/lib/api';
import NotFound from './NotFound';

function Spec({ icon: Icon, label, value }) {
  return (
    <div className="flex items-center gap-3 rounded-xl bg-muted/50 p-3">
      <Icon className="h-4 w-4 text-muted-foreground" aria-hidden />
      <div>
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="text-sm font-medium">{value}</p>
      </div>
    </div>
  );
}

function StaffLoansTab({ equipmentId }) {
  const { data: loans, isLoading } = useEquipmentLoans(equipmentId);
  const action = useLoanAction();
  if (!isLoading && loans.length === 0) {
    return (
      <EmptyState
        icon={ClipboardList}
        title="No loans yet"
        description="Requests for this item will show up here."
      />
    );
  }
  return (
    <Card className="overflow-hidden">
      <LoanTable
        loans={loans ?? []}
        isLoading={isLoading}
        showEquipment={false}
        pendingId={action.isPending ? action.variables?.loanId : null}
        onAction={(loan, a) =>
          action.mutate(
            { loanId: loan.id, action: a },
            {
              onError: (err) => toast.error(getErrorMessage(err)),
              onSuccess: () => toast.success(`Loan ${LOAN_ACTIONS[a].past}`),
            },
          )
        }
      />
    </Card>
  );
}

export default function EquipmentDetail() {
  const { id } = useParams();
  const { user, isStaff } = useAuth();
  const { data: item, isLoading, error, refetch } = useEquipment(id);
  const { data: categories } = useCategories();
  const [editing, setEditing] = useState(false);

  if (error?.response?.status === 404) {
    return (
      <NotFound
        title="Equipment not found"
        message="This item doesn’t exist or is no longer available."
      />
    );
  }
  if (error) return <ErrorState error={error} onRetry={refetch} />;

  if (isLoading) {
    return (
      <div className="grid gap-6 lg:grid-cols-5">
        <Skeleton className="aspect-[4/3] lg:col-span-3" />
        <div className="space-y-4 lg:col-span-2">
          <Skeleton className="h-8 w-2/3" />
          <Skeleton className="h-24" />
          <Skeleton className="h-64" />
        </div>
      </div>
    );
  }

  const overview = (
    <div className="grid gap-6 lg:grid-cols-5">
      <div className="space-y-6 lg:col-span-3">
        <div className="relative overflow-hidden rounded-2xl border">
          <EquipmentImage
            src={item.imageUrl}
            category={item.category}
            name={item.name}
            className="aspect-[16/9] w-full"
            iconClassName="h-20 w-20"
          />
          {!item.isActive && (
            <Badge variant="slate" className="absolute left-4 top-4">
              Inactive
            </Badge>
          )}
        </div>
        <Card>
          <CardHeader>
            <CardTitle>About this equipment</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm leading-relaxed text-muted-foreground">
              {item.description || 'No description provided.'}
            </p>
            <div className="grid gap-3 sm:grid-cols-3">
              <Spec icon={Layers} label="Category" value={item.category} />
              <Spec icon={MapPin} label="Location" value={item.location || '—'} />
              <Spec icon={ClipboardList} label="Total units" value={item.totalQuantity} />
            </div>
          </CardContent>
        </Card>
      </div>
      <div className="space-y-6 lg:col-span-2">
        <Card className="p-5">
          <StockBar
            available={item.availableQuantity}
            total={item.totalQuantity}
            equipmentId={item.id}
            size="lg"
          />
        </Card>
        {user.role === 'student' && <RequestLoanForm equipment={item} />}
        {isStaff && (
          <Card className="p-5 text-sm text-muted-foreground">
            Staff accounts manage loans rather than request them. See the{' '}
            <span className="font-medium text-foreground">Loans</span> tab for this item’s requests.
          </Card>
        )}
      </div>
    </div>
  );

  return (
    <div>
      <Button variant="ghost" size="sm" asChild className="-ml-2 mb-4">
        <Link to="/catalogue">
          <ArrowLeft /> Back to catalogue
        </Link>
      </Button>
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">{item.name}</h1>
            <Badge variant="blue">{item.category}</Badge>
          </div>
          {item.location && (
            <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
              <MapPin className="h-4 w-4" aria-hidden /> {item.location}
            </p>
          )}
        </div>
        {isStaff && (
          <div className="flex gap-2">
            <Button variant="outline" asChild>
              <Link to={`/staff/equipment/${item.id}/loans`}>
                <ExternalLink /> Loans page
              </Link>
            </Button>
            <Button onClick={() => setEditing(true)}>
              <Pencil /> Edit
            </Button>
          </div>
        )}
      </div>

      {isStaff ? (
        <Tabs defaultValue="overview">
          <TabsList>
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="loans">Loans</TabsTrigger>
          </TabsList>
          <TabsContent value="overview">{overview}</TabsContent>
          <TabsContent value="loans">
            <StaffLoansTab equipmentId={item.id} />
          </TabsContent>
        </Tabs>
      ) : (
        overview
      )}

      {isStaff && (
        <EquipmentForm
          open={editing}
          onOpenChange={setEditing}
          item={item}
          categories={categories}
        />
      )}
    </div>
  );
}
