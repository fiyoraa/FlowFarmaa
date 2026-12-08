import { Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { lazy, Suspense, useMemo, useState } from 'react';
import { CommandPalette, type CommandItem } from './components/ui/CommandPalette';
import { ToastProvider } from './components/ui/Toast';
import { ProtectedRoute } from './components/routing/ProtectedRoute';
import { RouteTitle } from './components/routing/RouteTitle';
import { LoadingState } from './components/ui/StateFeedback';
import { AuthProvider, getHomeRouteForRole, useAuth } from './contexts/AuthContext';
import { ThemeProvider } from './contexts/ThemeContext';
import { isSandboxMode } from './api/client';
import { triggerSandboxFridgeExcursion } from './api/demo-sandbox';
import { useQueryClient } from '@tanstack/react-query';
import { AdminBatchesPage } from './pages/admin/AdminBatchesPage';
import { AdminColdChainPage } from './pages/admin/AdminColdChainPage';
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage';
import { AdminDrugsPage } from './pages/admin/AdminDrugsPage';
import { AdminLedgerPage } from './pages/admin/AdminLedgerPage';
import { AdminPickupPage } from './pages/admin/AdminPickupPage';
import { LoginPage } from './pages/auth/LoginPage';
import { RegisterPage } from './pages/auth/RegisterPage';
import { CreatePrescriptionPage } from './pages/doctor/CreatePrescriptionPage';
import { DoctorPrescriptionsPage } from './pages/doctor/DoctorPrescriptionsPage';
import { PatientDashboardPage } from './pages/patient/PatientDashboardPage';
import { PharmacistPickupsPage } from './pages/pharmacist/PharmacistPickupsPage';
import { PharmacistQueuePage } from './pages/pharmacist/PharmacistQueuePage';
import { PrescriptionDetailPage } from './pages/pharmacist/PrescriptionDetailPage';
import { NotificationsPage } from './pages/shared/NotificationsPage';
// The developer gallery is a reviewer tour, not part of a workflow. It is split
// into its own chunk so the screens people use are not shipped with it.
const ComponentGalleryPage = lazy(() =>
  import('./pages/dev/ComponentGalleryPage').then((module) => ({
    default: module.ComponentGalleryPage,
  })),
);
import { getNavGroupsForRole } from './components/layout/AppShell';
import { useKeyboardShortcut } from './lib/use-keyboard-shortcut';

function HomeRedirect() {
  const { user, isAuthenticated, isBootstrapping } = useAuth();

  if (isBootstrapping) {
    return (
      <div className="mx-auto max-w-lg px-4 py-12">
        <LoadingState label="Loading FlowFarmaa..." />
      </div>
    );
  }

  if (!isAuthenticated || !user) {
    return <Navigate to="/login" replace />;
  }

  return <Navigate to={getHomeRouteForRole(user.role)} replace />;
}

/**
 * The command palette is owned by the app so it works on every screen and opens
 * with Ctrl or Cmd K. Pages can add their own items through the shell later.
 */
function GlobalCommandPalette() {
  const { user, isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  useKeyboardShortcut('k', (event) => {
    if (!(event.metaKey || event.ctrlKey)) return;
    event.preventDefault();
    setOpen((value) => !value);
  }, { meta: true });

  const items = useMemo<CommandItem[]>(() => {
    if (!user || !isAuthenticated) return [];
    const pageItems = getNavGroupsForRole(user.role).flatMap((group) =>
      group.items.map((item) => ({
        id: `page-${item.to}`,
        label: item.label,
        hint: group.heading,
        group: 'Pages',
        icon: null,
        onRun: () => navigate(item.to),
      })),
    );
    if (user.role === 'PHARMACY_ADMIN' && isSandboxMode()) {
      pageItems.push({
        id: 'action-simulate',
        label: 'Simulate fridge failure',
        hint: 'Demo',
        group: 'Actions',
        icon: null,
        onRun: () => {
          triggerSandboxFridgeExcursion();
          void queryClient.invalidateQueries();
          navigate('/admin/cold-chain');
        },
      });
    }
    return pageItems;
  }, [user, isAuthenticated, navigate, queryClient]);

  if (!isAuthenticated) return null;

  return (
    <CommandPalette
      open={open}
      onClose={() => setOpen(false)}
      items={items}
      query={query}
      onQueryChange={setQuery}
    />
  );
}

export function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <RouteTitle />
          <GlobalCommandPalette />
          <Routes>
            <Route path="/" element={<HomeRedirect />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route
              path="/dev/components"
              element={
                <Suspense fallback={<LoadingState label="Loading the component gallery" />}>
                  <ComponentGalleryPage />
                </Suspense>
              }
            />

            {/* Doctor */}
            <Route
              path="/doctor"
              element={
                <ProtectedRoute allowedRoles={['DOCTOR']}>
                  <DoctorPrescriptionsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/doctor/new"
              element={
                <ProtectedRoute allowedRoles={['DOCTOR']}>
                  <CreatePrescriptionPage />
                </ProtectedRoute>
              }
            />

            {/* Pharmacist (accessible to both PHARMACIST and PHARMACY_ADMIN) */}
            <Route
              path="/pharmacist"
              element={
                <ProtectedRoute allowedRoles={['PHARMACIST', 'PHARMACY_ADMIN']}>
                  <PharmacistQueuePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/pharmacist/prescriptions/:id"
              element={
                <ProtectedRoute allowedRoles={['PHARMACIST', 'PHARMACY_ADMIN']}>
                  <PrescriptionDetailPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/pharmacist/pickups"
              element={
                <ProtectedRoute allowedRoles={['PHARMACIST', 'PHARMACY_ADMIN']}>
                  <PharmacistPickupsPage />
                </ProtectedRoute>
              }
            />

            {/* Patient */}
            <Route
              path="/patient"
              element={
                <ProtectedRoute allowedRoles={['PATIENT']}>
                  <PatientDashboardPage />
                </ProtectedRoute>
              }
            />

            {/* Shared Notifications */}
            <Route
              path="/notifications"
              element={
                <ProtectedRoute>
                  <NotificationsPage />
                </ProtectedRoute>
              }
            />

            {/* Pharmacy Admin */}
            <Route
              path="/admin/dashboard"
              element={
                <ProtectedRoute allowedRoles={['PHARMACY_ADMIN']}>
                  <AdminDashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/drugs"
              element={
                <ProtectedRoute allowedRoles={['PHARMACY_ADMIN']}>
                  <AdminDrugsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/batches"
              element={
                <ProtectedRoute allowedRoles={['PHARMACY_ADMIN']}>
                  <AdminBatchesPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/ledger"
              element={
                <ProtectedRoute allowedRoles={['PHARMACY_ADMIN']}>
                  <AdminLedgerPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/pickup"
              element={
                <ProtectedRoute allowedRoles={['PHARMACY_ADMIN']}>
                  <AdminPickupPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/cold-chain"
              element={
                <ProtectedRoute allowedRoles={['PHARMACY_ADMIN']}>
                  <AdminColdChainPage />
                </ProtectedRoute>
              }
            />

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
