import { Check, X } from 'lucide-react';
import { cn } from '@/lib/utils';

const STEPS = ['pending', 'confirmed', 'completed'];
const LABELS = {
  pending: 'Requested',
  confirmed: 'Confirmed',
  completed: 'Returned',
  cancelled: 'Cancelled',
};

export function LoanTimeline({ status }) {
  const cancelled = status === 'cancelled';
  const steps = cancelled ? ['pending', 'cancelled'] : STEPS;
  const currentIndex = cancelled ? 1 : STEPS.indexOf(status);

  return (
    <ol className="flex w-full items-center" aria-label={`Loan progress: ${LABELS[status]}`}>
      {steps.map((step, i) => {
        const done = i <= currentIndex;
        const isCancel = step === 'cancelled';
        return (
          <li key={step} className={cn('flex items-center', i < steps.length - 1 && 'flex-1')}>
            <div className="flex flex-col items-center gap-1">
              <span
                className={cn(
                  'flex h-6 w-6 items-center justify-center rounded-full border-2 text-[10px] font-semibold transition-colors',
                  isCancel && 'border-rose-500 bg-rose-500 text-white',
                  !isCancel && done && 'border-primary bg-primary text-primary-foreground',
                  !isCancel && !done && 'border-border bg-card text-muted-foreground',
                )}
                aria-current={i === currentIndex ? 'step' : undefined}
              >
                {isCancel ? (
                  <X className="h-3.5 w-3.5" />
                ) : done ? (
                  <Check className="h-3.5 w-3.5" />
                ) : (
                  i + 1
                )}
              </span>
              <span
                className={cn(
                  'whitespace-nowrap text-[11px] font-medium',
                  isCancel
                    ? 'text-rose-600 dark:text-rose-400'
                    : done
                      ? 'text-foreground'
                      : 'text-muted-foreground',
                )}
              >
                {LABELS[step]}
              </span>
            </div>
            {i < steps.length - 1 && (
              <div
                className={cn(
                  'mx-2 mb-5 h-0.5 flex-1 rounded-full',
                  i < currentIndex
                    ? steps[i + 1] === 'cancelled'
                      ? 'bg-rose-300 dark:bg-rose-800'
                      : 'bg-primary'
                    : 'bg-border',
                )}
              />
            )}
          </li>
        );
      })}
    </ol>
  );
}
