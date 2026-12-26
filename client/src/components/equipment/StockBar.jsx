import { usePulse } from '@/hooks/useRealtime';
import { cn, stockTone } from '@/lib/utils';

const TONES = {
  high: { bar: 'bg-emerald-500', text: 'text-emerald-600 dark:text-emerald-400' },
  medium: { bar: 'bg-amber-500', text: 'text-amber-600 dark:text-amber-400' },
  low: { bar: 'bg-rose-500', text: 'text-rose-600 dark:text-rose-400' },
  out: { bar: 'bg-rose-500', text: 'text-rose-600 dark:text-rose-400' },
};

export function StockBar({ available, total, equipmentId, size = 'default', className }) {
  const pulse = usePulse(equipmentId);
  const tone = stockTone(available, total);
  const percent = total > 0 ? Math.round((available / total) * 100) : 0;

  return (
    <div className={cn('space-y-1.5', className)} data-tone={tone}>
      <div className="flex items-baseline justify-between text-sm">
        <span className="text-muted-foreground">
          {tone === 'out' ? (
            <span className="font-medium text-rose-600 dark:text-rose-400">Out of stock</span>
          ) : (
            'Availability'
          )}
        </span>
        <span className={cn('tabular-nums', size === 'lg' && 'text-base')}>
          <span
            key={pulse}
            className={cn(
              'inline-block font-semibold',
              TONES[tone].text,
              pulse > 0 && 'animate-stock-pulse',
            )}
          >
            {available}
          </span>
          <span className="text-muted-foreground"> / {total} available</span>
        </span>
      </div>
      <div
        role="progressbar"
        aria-label="Units available"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={available}
        className={cn(
          'w-full overflow-hidden rounded-full bg-muted',
          size === 'lg' ? 'h-2.5' : 'h-1.5',
        )}
      >
        <div
          className={cn('h-full rounded-full transition-all duration-500', TONES[tone].bar)}
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  );
}
