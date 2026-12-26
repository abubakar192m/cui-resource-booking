import {
  ClipboardList,
  FlaskConical,
  History,
  LayoutDashboard,
  Microscope,
  PackageSearch,
  Users,
  Wrench,
} from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { usePendingCount } from '@/hooks/useLoans';
import { cn } from '@/lib/utils';

export const NAV_ITEMS = [
  {
    to: '/',
    label: 'Dashboard',
    icon: LayoutDashboard,
    roles: ['student', 'staff', 'admin'],
    end: true,
  },
  {
    to: '/catalogue',
    label: 'Equipment Catalogue',
    icon: PackageSearch,
    roles: ['student', 'staff', 'admin'],
  },
  { to: '/my-loans', label: 'My Loans', icon: ClipboardList, roles: ['student'] },
  {
    to: '/staff/loans',
    label: 'All Loans',
    icon: ClipboardList,
    roles: ['staff', 'admin'],
    badge: 'pending',
  },
  { to: '/staff/equipment', label: 'Manage Equipment', icon: Wrench, roles: ['staff', 'admin'] },
  { to: '/admin/users', label: 'Users', icon: Users, roles: ['admin'] },
  { to: '/activity', label: 'Activity Log', icon: History, roles: ['staff', 'admin'] },
];

export function Logo({ className }) {
  return (
    <div className={cn('flex items-center gap-2.5', className)}>
      <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary shadow-lg shadow-blue-900/40">
        <FlaskConical className="h-5 w-5 text-white" aria-hidden />
      </div>
      <div className="leading-tight">
        <p className="text-[15px] font-semibold tracking-tight text-white">CUI ResourceHub</p>
        <p className="text-[11px] text-blue-200/70">Campus lab equipment</p>
      </div>
    </div>
  );
}

export function Sidebar({ onNavigate }) {
  const { user, isStaff } = useAuth();
  const { data: pending } = usePendingCount({ enabled: isStaff });
  const items = NAV_ITEMS.filter((item) => item.roles.includes(user?.role));

  return (
    <div className="flex h-full flex-col bg-navy text-blue-100">
      <div className="px-5 py-5">
        <Logo />
      </div>
      <nav className="flex-1 space-y-1 px-3" aria-label="Main">
        {items.map(({ to, label, icon: Icon, end, badge }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            onClick={onNavigate}
            className={({ isActive }) =>
              cn(
                'group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:ring-blue-300',
                isActive
                  ? 'bg-white/10 text-white shadow-inner'
                  : 'text-blue-200/80 hover:bg-white/5 hover:text-white',
              )
            }
          >
            {({ isActive }) => (
              <>
                <span
                  className={cn(
                    'h-5 w-1 rounded-full transition-colors',
                    isActive ? 'bg-blue-400' : 'bg-transparent',
                  )}
                  aria-hidden
                />
                <Icon className="h-[18px] w-[18px]" aria-hidden />
                <span className="flex-1">{label}</span>
                {badge === 'pending' && pending > 0 && (
                  <span
                    className="rounded-full bg-amber-400 px-2 py-0.5 text-[11px] font-bold text-navy"
                    aria-label={`${pending} pending`}
                  >
                    {pending}
                  </span>
                )}
              </>
            )}
          </NavLink>
        ))}
      </nav>
      <div className="m-3 rounded-2xl bg-white/5 p-4 text-xs text-blue-200/80">
        <Microscope className="mb-2 h-5 w-5 text-blue-300" aria-hidden />
        Availability updates live — no refresh needed.
      </div>
    </div>
  );
}
