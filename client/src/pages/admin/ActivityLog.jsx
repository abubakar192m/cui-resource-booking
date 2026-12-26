import { useState } from 'react';
import { History } from 'lucide-react';
import { EmptyState, ErrorState, PageHeader, Pagination } from '@/components/common';
import { ActivityIcon, describeActivity } from '@/components/dashboard/ActivityFeed';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/misc';
import { useActivity } from '@/hooks/useAdmin';
import { capitalize, formatDateTime, timeAgo } from '@/lib/utils';

export default function ActivityLog() {
  const [page, setPage] = useState(1);
  const { data, isLoading, error, refetch } = useActivity(page);

  return (
    <div>
      <PageHeader
        title="Activity log"
        description="Every change to equipment, loans and roles — newest first."
      />
      {error ? (
        <ErrorState error={error} onRetry={refetch} />
      ) : isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 8 }, (_, i) => (
            <Skeleton key={i} className="h-14" />
          ))}
        </div>
      ) : data.items.length === 0 ? (
        <EmptyState icon={History} title="No activity yet" />
      ) : (
        <>
          <Card className="p-2 sm:p-4">
            <ol className="relative">
              {data.items.map((entry, i) => (
                <li key={entry.id} className="relative flex gap-4 pb-5 last:pb-0">
                  {i < data.items.length - 1 && (
                    <span
                      className="absolute left-4 top-9 h-[calc(100%-2.25rem)] w-px bg-border"
                      aria-hidden
                    />
                  )}
                  <ActivityIcon action={entry.action} />
                  <div className="min-w-0 flex-1 pt-0.5">
                    <p className="text-sm">
                      <span className="font-medium">{entry.actor?.name}</span>{' '}
                      {entry.actor?.role && (
                        <Badge variant="slate" className="mr-1 align-middle text-[10px]">
                          {capitalize(entry.actor.role)}
                        </Badge>
                      )}
                      <span className="text-muted-foreground">{describeActivity(entry)}</span>
                    </p>
                    <p
                      className="text-xs text-muted-foreground"
                      title={formatDateTime(entry.createdAt)}
                    >
                      {timeAgo(entry.createdAt)} · {entry.action.replace(/_/g, ' ').toLowerCase()}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </Card>
          <Pagination
            page={page}
            totalPages={Math.ceil(data.meta.total / data.meta.pageSize)}
            onChange={setPage}
          />
        </>
      )}
    </div>
  );
}
