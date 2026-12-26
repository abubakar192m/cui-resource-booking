import { availability } from '@/lib/format';

const STYLE = {
  available: 'bg-accent-soft text-accent-strong border-accent/30',
  low: 'bg-warn-soft text-warn border-warn/30',
  none: 'bg-danger-soft text-danger border-danger/30',
} as const;

const MARK = { available: '●', low: '◐', none: '○' } as const;

// The count and a word carry the meaning; the colour and symbol only repeat it.
export function AvailabilityBadge({ available, total }: { available: number; total: number }) {
  const a = availability(available, total);
  return (
    <span className="inline-flex flex-wrap items-center gap-2 text-sm">
      <span
        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-medium ${STYLE[a.level]}`}
      >
        <span aria-hidden="true">{MARK[a.level]}</span>
        {a.label}
      </span>
      <span className="text-muted">{a.count}</span>
    </span>
  );
}
