import Link from 'next/link';
import { resourcesHref } from '@/lib/search-params';

const linkClass = 'rounded-md border border-line bg-card px-3 py-1.5 hover:bg-paper';
// Disabled links stay readable (contrast), shown with a dashed border instead of faded text.
const offClass = 'rounded-md border border-dashed border-line px-3 py-1.5 text-muted';

export function Pagination({ q, page, totalPages }: { q: string; page: number; totalPages: number }) {
  if (totalPages <= 1) return null;
  return (
    <nav aria-label="Pages" className="flex items-center justify-between gap-3 text-sm">
      {page > 1 ? (
        <Link href={resourcesHref(q, Math.min(page - 1, totalPages))} className={linkClass} rel="prev">
          ← Previous
        </Link>
      ) : (
        <span className={offClass} aria-hidden="true">
          ← Previous
        </span>
      )}
      <span aria-current="page">
        Page {page} of {totalPages}
      </span>
      {page < totalPages ? (
        <Link href={resourcesHref(q, page + 1)} className={linkClass} rel="next">
          Next →
        </Link>
      ) : (
        <span className={offClass} aria-hidden="true">
          Next →
        </span>
      )}
    </nav>
  );
}
