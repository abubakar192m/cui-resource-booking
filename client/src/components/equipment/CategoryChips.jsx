import { cn } from '@/lib/utils';
import { categoryStyle } from './categoryStyle';

export function CategoryChips({ categories = [], value, onChange }) {
  const chip = (label, active, onClick, Icon) => (
    <button
      key={label}
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring',
        active
          ? 'border-primary bg-primary text-primary-foreground shadow-sm'
          : 'bg-card text-muted-foreground hover:border-primary/40 hover:text-foreground',
      )}
    >
      {Icon && <Icon className="h-3.5 w-3.5" aria-hidden />}
      {label}
    </button>
  );

  return (
    <div
      className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1"
      role="group"
      aria-label="Filter by category"
    >
      {chip('All', !value, () => onChange(''))}
      {categories.map((c) =>
        chip(c, value === c, () => onChange(value === c ? '' : c), categoryStyle(c).icon),
      )}
    </div>
  );
}
