import { CheckCircle2, Clock, PackageCheck, XCircle } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { capitalize } from '@/lib/utils';

export const STATUS_STYLES = {
  pending: { variant: 'amber', icon: Clock },
  confirmed: { variant: 'blue', icon: CheckCircle2 },
  completed: { variant: 'slate', icon: PackageCheck },
  cancelled: { variant: 'rose', icon: XCircle },
};

export function LoanStatusBadge({ status, className }) {
  const style = STATUS_STYLES[status] ?? { variant: 'outline', icon: null };
  const Icon = style.icon;
  return (
    <Badge variant={style.variant} className={className} data-status={status}>
      {Icon && <Icon className="h-3 w-3" aria-hidden />}
      {capitalize(status)}
    </Badge>
  );
}
