import { AnimatePresence, motion } from 'framer-motion';
import {
  CheckCircle2,
  Edit3,
  PackageCheck,
  PackagePlus,
  PackageX,
  Send,
  Shield,
  UserPlus,
  XCircle,
} from 'lucide-react';
import { cn, timeAgo } from '@/lib/utils';

const ACTIONS = {
  LOAN_CREATED: {
    icon: Send,
    tone: 'text-amber-500 bg-amber-50 dark:bg-amber-950',
    verb: 'requested',
  },
  LOAN_CONFIRMED: {
    icon: CheckCircle2,
    tone: 'text-blue-500 bg-blue-50 dark:bg-blue-950',
    verb: 'confirmed a loan of',
  },
  LOAN_COMPLETED: {
    icon: PackageCheck,
    tone: 'text-slate-500 bg-slate-100 dark:bg-slate-800',
    verb: 'completed a loan of',
  },
  LOAN_CANCELLED: {
    icon: XCircle,
    tone: 'text-rose-500 bg-rose-50 dark:bg-rose-950',
    verb: 'cancelled a loan of',
  },
  EQUIPMENT_CREATED: {
    icon: PackagePlus,
    tone: 'text-emerald-500 bg-emerald-50 dark:bg-emerald-950',
    verb: 'added',
  },
  EQUIPMENT_UPDATED: {
    icon: Edit3,
    tone: 'text-blue-500 bg-blue-50 dark:bg-blue-950',
    verb: 'updated',
  },
  EQUIPMENT_DEACTIVATED: {
    icon: PackageX,
    tone: 'text-rose-500 bg-rose-50 dark:bg-rose-950',
    verb: 'deactivated',
  },
  USER_REGISTERED: {
    icon: UserPlus,
    tone: 'text-emerald-500 bg-emerald-50 dark:bg-emerald-950',
    verb: 'joined ResourceHub',
  },
  USER_ROLE_CHANGED: {
    icon: Shield,
    tone: 'text-violet-500 bg-violet-50 dark:bg-violet-950',
    verb: 'changed the role of',
  },
};

export function describeActivity(entry) {
  const meta = entry.meta ?? {};
  const action = ACTIONS[entry.action];
  const verb = action?.verb ?? entry.action.toLowerCase().replace(/_/g, ' ');
  switch (entry.action) {
    case 'LOAN_CREATED':
      return `${verb} ${meta.quantity} × ${meta.equipmentName}`;
    case 'LOAN_CONFIRMED':
    case 'LOAN_COMPLETED':
    case 'LOAN_CANCELLED':
      return `${verb} ${meta.quantity} × ${meta.equipmentName}${meta.studentName ? ` (${meta.studentName})` : ''}`;
    case 'USER_ROLE_CHANGED':
      return `${verb} ${meta.name} to ${String(meta.to).toLowerCase()}`;
    case 'USER_REGISTERED':
      return verb;
    default:
      return `${verb} ${meta.name ?? entry.entity}`;
  }
}

export function ActivityIcon({ action, className }) {
  const style = ACTIONS[action] ?? {
    icon: Edit3,
    tone: 'text-slate-500 bg-slate-100 dark:bg-slate-800',
  };
  const Icon = style.icon;
  return (
    <span
      className={cn(
        'flex h-8 w-8 shrink-0 items-center justify-center rounded-full',
        style.tone,
        className,
      )}
    >
      <Icon className="h-4 w-4" aria-hidden />
    </span>
  );
}

export function ActivityFeed({ items = [] }) {
  if (!items.length) {
    return <p className="py-8 text-center text-sm text-muted-foreground">No activity yet.</p>;
  }
  return (
    <ul className="space-y-1" aria-live="polite">
      <AnimatePresence initial={false}>
        {items.map((entry) => (
          <motion.li
            key={entry.id}
            layout
            initial={{ opacity: 0, x: -8 }}
            animate={{ opacity: 1, x: 0 }}
            className="flex items-start gap-3 rounded-xl p-2 hover:bg-muted/50"
          >
            <ActivityIcon action={entry.action} />
            <div className="min-w-0 text-sm">
              <p className="leading-snug">
                <span className="font-medium">{entry.actor?.name ?? 'Someone'}</span>{' '}
                <span className="text-muted-foreground">{describeActivity(entry)}</span>
              </p>
              <p className="text-xs text-muted-foreground">{timeAgo(entry.createdAt)}</p>
            </div>
          </motion.li>
        ))}
      </AnimatePresence>
    </ul>
  );
}
