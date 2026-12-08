import { ShieldAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import type { UserRole } from '../../api/types';
import { getHomeRouteForRole, useAuth } from '../../contexts/AuthContext';
import { Button } from '../ui/Button';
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
      <div className="mx-auto max-w-lg px-4 py-12">
        <LoadingState label="Restoring your session" />
      </div>
    );
  }

  if (!isAuthenticated || !user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return (
      <div className="mx-auto max-w-md px-4 py-12">
        <div className="rounded-panel border border-border bg-surface-panel p-6 text-center">
          <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-danger-subtle text-danger">
            <ShieldAlert aria-hidden="true" className="h-5 w-5" />
          </span>
          <h1 className="mt-3 text-section-title text-primary">This page is not for your role</h1>
          <p className="mt-1 text-body text-secondary">
            Your account does not have access to this page.
          </p>
          <Link to={getHomeRouteForRole(user.role)} className="mt-4 inline-block">
            <Button level="primary">Go to my workspace</Button>
          </Link>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
