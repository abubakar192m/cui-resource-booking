import Link from 'next/link';
import type { Resource } from '@/lib/types';
import { AvailabilityBadge } from './availability-badge';

export function ResourceCard({ resource }: { resource: Resource }) {
  return (
    <li className="flex flex-col gap-3 rounded-lg border border-line bg-card p-4">
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-base font-semibold leading-snug">
          <Link href={`/resources/${resource.id}`} className="hover:underline">
            {resource.name}
          </Link>
        </h2>
        <span className="shrink-0 rounded bg-paper px-2 py-0.5 text-xs text-muted">
          {resource.category}
        </span>
      </div>
      {resource.description && (
        <p className="line-clamp-2 text-sm text-muted">{resource.description}</p>
      )}
      <div className="mt-auto flex flex-wrap items-center justify-between gap-2">
        <AvailabilityBadge
          id={resource.id}
          available={resource.availableQuantity}
          total={resource.totalQuantity}
        />
        {resource.location && <span className="text-xs text-muted">{resource.location}</span>}
      </div>
    </li>
  );
}
