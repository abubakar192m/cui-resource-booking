import { Outlet } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import Forbidden from '@/pages/Forbidden';

export function RoleRoute({ roles, children }) {
  const { user } = useAuth();
  if (!user || !roles.includes(user.role)) return <Forbidden />;
  return children ?? <Outlet />;
}
