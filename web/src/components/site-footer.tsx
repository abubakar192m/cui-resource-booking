import { SITE } from '@/lib/site';
import { LiveStatus } from './live-status';

// Shown on every page, global-error included (that page renders it itself).
export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-line bg-card">
      <div className="mx-auto flex max-w-5xl flex-col gap-1 px-4 py-5 text-sm text-muted sm:flex-row sm:items-center sm:justify-between">
        <p>
          Built by <span className="font-semibold text-ink">{SITE.authorName}</span> · Reg. No.{' '}
          <span className="font-semibold text-ink">{SITE.regNo}</span>
        </p>
        <p>
          {SITE.title} · CSC337 Advanced Web Technologies
          <LiveStatus />
        </p>
      </div>
    </footer>
  );
}
