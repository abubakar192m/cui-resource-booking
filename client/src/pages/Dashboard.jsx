import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Package,
  PackageCheck,
  PackageSearch,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { ErrorState, PageHeader } from '@/components/common';
import { ActivityFeed } from '@/components/dashboard/ActivityFeed';
import { AvailabilityChart } from '@/components/dashboard/AvailabilityChart';
import { StatTile } from '@/components/dashboard/StatTile';
import { EquipmentImage } from '@/components/equipment/EquipmentImage';
import { LoanStatusBadge } from '@/components/loans/LoanStatusBadge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/misc';
import { useAuth } from '@/context/AuthContext';
import { useDashboardStats } from '@/hooks/useAdmin';
import { formatDate } from '@/lib/utils';

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

function StudentDashboard({ stats, isLoading }) {
  const tiles = [
    { label: 'My active loans', value: stats?.activeLoans, icon: CheckCircle2, tone: 'blue' },
    { label: 'Pending requests', value: stats?.pendingLoans, icon: Clock, tone: 'amber' },
    { label: 'Completed loans', value: stats?.completedLoans, icon: PackageCheck, tone: 'slate' },
    {
      label: 'Equipment available now',
      value: stats?.availableEquipment,
      icon: Package,
      tone: 'emerald',
    },
  ];
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {tiles.map((t, i) => (
          <StatTile key={t.label} {...t} index={i} isLoading={isLoading} />
        ))}
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>My recent loans</CardTitle>
              <CardDescription>Your latest requests and their status</CardDescription>
            </div>
            <Button variant="ghost" size="sm" asChild>
              <Link to="/my-loans">
                View all <ArrowRight />
              </Link>
            </Button>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="space-y-3">
                {[0, 1, 2].map((i) => (
                  <Skeleton key={i} className="h-14" />
                ))}
              </div>
            ) : stats.recentLoans.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                You haven’t requested anything yet.
              </p>
            ) : (
              <ul className="divide-y">
                {stats.recentLoans.map((loan) => (
                  <li key={loan.id}>
                    <Link
                      to={`/loans/${loan.id}`}
                      className="flex items-center gap-3 rounded-xl px-1 py-3 hover:bg-muted/40"
                    >
                      <EquipmentImage
                        src={loan.equipment?.imageUrl}
                        category={loan.equipment?.category}
                        name={loan.equipment?.name}
                        className="h-10 w-10 shrink-0 rounded-xl"
                        iconClassName="h-5 w-5"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium">
                          {loan.quantity} × {loan.equipment?.name}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {formatDate(loan.startDate)} → {formatDate(loan.endDate)}
                        </p>
                      </div>
                      <LoanStatusBadge status={loan.status} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
        <Card className="flex flex-col justify-between overflow-hidden bg-gradient-to-br from-navy to-blue-700 text-white">
          <CardHeader>
            <PackageSearch className="h-8 w-8 text-blue-200" aria-hidden />
            <CardTitle className="text-xl text-white">Need something for your lab?</CardTitle>
            <CardDescription className="text-blue-100/80">
              Browse {stats?.availableEquipment ?? 'all'} items available right now, with live
              stock.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild variant="secondary" className="w-full">
              <Link to="/catalogue">
                Open catalogue <ArrowRight />
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    </>
  );
}

function StaffDashboard({ stats, isLoading }) {
  const tiles = [
    {
      label: 'Pending approvals',
      value: stats?.pendingApprovals,
      icon: ClipboardCheck,
      tone: 'amber',
    },
    { label: 'Active loans', value: stats?.activeLoans, icon: CheckCircle2, tone: 'blue' },
    {
      label: 'Low-stock items (≤20%)',
      value: stats?.lowStockItems,
      icon: AlertTriangle,
      tone: 'rose',
    },
    { label: 'Total equipment', value: stats?.totalEquipment, icon: Package, tone: 'emerald' },
  ];
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {tiles.map((t, i) => (
          <StatTile key={t.label} {...t} index={i} isLoading={isLoading} />
        ))}
      </div>
      <div className="mt-6 grid gap-6 xl:grid-cols-5">
        <Card className="xl:col-span-3">
          <CardHeader>
            <CardTitle>Availability</CardTitle>
            <CardDescription>Available vs on loan — top 8 items by units out</CardDescription>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <Skeleton className="h-72" />
            ) : (
              <AvailabilityChart data={stats.availability} />
            )}
          </CardContent>
        </Card>
        <Card className="xl:col-span-2">
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>Recent activity</CardTitle>
              <CardDescription>Updates live</CardDescription>
            </div>
            <Button variant="ghost" size="sm" asChild>
              <Link to="/activity">
                All <ArrowRight />
              </Link>
            </Button>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="space-y-3">
                {[0, 1, 2, 3].map((i) => (
                  <Skeleton key={i} className="h-10" />
                ))}
              </div>
            ) : (
              <ActivityFeed items={stats.recentActivity} />
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}

export default function Dashboard() {
  const { user, isStaff } = useAuth();
  const { data: stats, isLoading, error, refetch } = useDashboardStats();

  return (
    <div>
      <PageHeader
        title={`${greeting()}, ${user.name.split(' ')[0]}`}
        description={
          isStaff
            ? 'Here’s what needs your attention in the labs today.'
            : 'Here’s an overview of your equipment loans.'
        }
        actions={
          isStaff && stats?.pendingApprovals > 0 ? (
            <Button asChild>
              <Link to="/staff/loans?status=pending">
                Review {stats.pendingApprovals} pending <ArrowRight />
              </Link>
            </Button>
          ) : null
        }
      />
      {error ? (
        <ErrorState error={error} onRetry={refetch} />
      ) : isStaff ? (
        <StaffDashboard stats={stats} isLoading={isLoading} />
      ) : (
        <StudentDashboard stats={stats} isLoading={isLoading} />
      )}
    </div>
  );
}
