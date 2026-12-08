import { Navigate, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from './components/routing/ProtectedRoute';
import { RouteTitle } from './components/routing/RouteTitle';
import { LoadingState } from './components/ui/StateFeedback';
import { AuthProvider, getHomeRouteForRole, useAuth } from './contexts/AuthContext';
import { ThemeProvider } from './contexts/ThemeContext';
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

export function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <RouteTitle />
        <Routes>
          <Route path="/" element={<HomeRedirect />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />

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
    </ThemeProvider>
  );
}
