import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router-dom';
import { AppShell } from '@/components/layout/AppShell';
import { FullPageSpinner, GuestRoute, ProtectedRoute } from '@/routes/ProtectedRoute';
import { RoleRoute } from '@/routes/RoleRoute';

const ActivityLog = lazy(() => import('@/pages/admin/ActivityLog'));
const Users = lazy(() => import('@/pages/admin/Users'));
const Catalogue = lazy(() => import('@/pages/Catalogue'));
const Dashboard = lazy(() => import('@/pages/Dashboard'));
const EquipmentDetail = lazy(() => import('@/pages/EquipmentDetail'));
const LoanDetail = lazy(() => import('@/pages/LoanDetail'));
const Login = lazy(() => import('@/pages/Login'));
const MyLoans = lazy(() => import('@/pages/MyLoans'));
const NotFound = lazy(() => import('@/pages/NotFound'));
const Register = lazy(() => import('@/pages/Register'));
const AllLoans = lazy(() => import('@/pages/staff/AllLoans'));
const EquipmentLoans = lazy(() => import('@/pages/staff/EquipmentLoans'));
const ManageEquipment = lazy(() => import('@/pages/staff/ManageEquipment'));

const STAFF = ['staff', 'admin'];

export default function App() {
  return (
    <Suspense fallback={<FullPageSpinner />}>
      <Routes>
        <Route element={<GuestRoute />}>
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
        </Route>

        <Route element={<ProtectedRoute />}>
          <Route element={<AppShell />}>
            <Route index element={<Dashboard />} />
            <Route path="catalogue" element={<Catalogue />} />
            <Route path="equipment/:id" element={<EquipmentDetail />} />
            <Route path="loans/:id" element={<LoanDetail />} />

            <Route element={<RoleRoute roles={['student']} />}>
              <Route path="my-loans" element={<MyLoans />} />
            </Route>

            <Route element={<RoleRoute roles={STAFF} />}>
              <Route path="staff/loans" element={<AllLoans />} />
              <Route path="staff/equipment" element={<ManageEquipment />} />
              <Route path="staff/equipment/:id/loans" element={<EquipmentLoans />} />
              <Route path="activity" element={<ActivityLog />} />
            </Route>

            <Route element={<RoleRoute roles={['admin']} />}>
              <Route path="admin/users" element={<Users />} />
            </Route>

            <Route path="*" element={<NotFound />} />
          </Route>
        </Route>
      </Routes>
    </Suspense>
  );
}
