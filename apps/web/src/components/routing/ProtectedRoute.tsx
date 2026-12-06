import { ShieldAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import type { UserRole } from '../../api/types';
import { getHomeRouteForRole, useAuth } from '../../contexts/AuthContext';
import { LoadingState } from '../ui/StateFeedback';

export function ProtectedRoute({
  allowedRoles,
  children,
}: {
  allowedRoles?: UserRole[];
  children: ReactNode;
}) {
  const { user, isAuthenticated, isBootstrapping } = useAuth();
  const location = useLocation();

  if (isBootstrapping) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16">
        <LoadingState label="Restoring your pharmacy session..." />
      </div>
    );
  }

  if (!isAuthenticated || !user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return (
      <div className="mx-auto max-w-md px-4 py-16">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm dark:border-[#1E2E2E] dark:bg-[#131D1D]">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300">
            <ShieldAlert className="h-5 w-5" />
          </div>
          <h1 className="mt-3 text-lg font-semibold text-slate-900 dark:text-white">
            Access restricted
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            This page is not available for your current role.
          </p>
          <Link
            to={getHomeRouteForRole(user.role)}
            className="mt-5 inline-flex items-center justify-center rounded-lg bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-700"
          >
            Go to my workspace
          </Link>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
