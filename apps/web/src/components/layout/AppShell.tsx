import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bell,
  Boxes,
  CalendarClock,
  ClipboardList,
  FilePlus2,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Pill,
  RotateCcw,
  ShieldCheck,
  Sun,
  ThermometerSnowflake,
  UserCheck,
  X,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { isSandboxMode } from '../../api/client';
import { resetSandboxState } from '../../api/demo-sandbox';
import { notificationsApi } from '../../api/endpoints';
import type { UserRole } from '../../api/types';
import { useAuth } from '../../contexts/AuthContext';
import { useTheme } from '../../contexts/ThemeContext';
import { USER_ROLE } from '../../lib/labels';
import { DemoBar, PageHeader } from '../ui/PageHeader';

interface NavItem {
  to: string;
  label: string;
  icon: ReactNode;
  end?: boolean;
}

interface NavGroup {
  heading: string;
  items: NavItem[];
}

function getNavGroupsForRole(role: UserRole): NavGroup[] {
  switch (role) {
    case 'DOCTOR':
      return [
        {
          heading: 'Prescribing',
          items: [
            { to: '/doctor', label: 'My prescriptions', icon: <ClipboardList className="h-4 w-4" />, end: true },
            { to: '/doctor/new', label: 'New prescription', icon: <FilePlus2 className="h-4 w-4" /> },
            { to: '/notifications', label: 'Notifications', icon: <Bell className="h-4 w-4" /> },
          ],
        },
      ];

    case 'PHARMACIST':
      return [
        {
          heading: 'Dispensary',
          items: [
            { to: '/pharmacist', label: 'Prescription queue', icon: <ClipboardList className="h-4 w-4" />, end: true },
            { to: '/pharmacist/pickups', label: 'Counter pickups', icon: <UserCheck className="h-4 w-4" /> },
            { to: '/notifications', label: 'Notifications', icon: <Bell className="h-4 w-4" /> },
          ],
        },
      ];

    case 'PATIENT':
      return [
        {
          heading: 'My care',
          items: [
            { to: '/patient', label: 'My prescriptions', icon: <ClipboardList className="h-4 w-4" />, end: true },
            { to: '/notifications', label: 'Notifications', icon: <Bell className="h-4 w-4" /> },
          ],
        },
      ];

    case 'PHARMACY_ADMIN':
      return [
        {
          heading: 'Operations',
          items: [
            { to: '/admin/dashboard', label: 'Analytics', icon: <LayoutDashboard className="h-4 w-4" /> },
            { to: '/admin/cold-chain', label: 'Cold chain', icon: <ThermometerSnowflake className="h-4 w-4" /> },
            { to: '/admin/drugs', label: 'Drug formulary', icon: <Pill className="h-4 w-4" /> },
            { to: '/admin/batches', label: 'Inventory', icon: <Boxes className="h-4 w-4" /> },
            { to: '/admin/ledger', label: 'Stock ledger', icon: <History className="h-4 w-4" /> },
            { to: '/admin/pickup', label: 'Counters and slots', icon: <CalendarClock className="h-4 w-4" /> },
          ],
        },
        {
          heading: 'Dispensary',
          items: [
            { to: '/pharmacist', label: 'Prescription queue', icon: <ShieldCheck className="h-4 w-4" />, end: true },
            { to: '/pharmacist/pickups', label: 'Counter pickups', icon: <UserCheck className="h-4 w-4" /> },
            { to: '/notifications', label: 'Notifications', icon: <Bell className="h-4 w-4" /> },
          ],
        },
      ];
  }
}

export function AppShell({
  title,
  subtitle,
  updatedAt,
  actions,
  children,
}: {
  title: string;
  subtitle?: string;
  updatedAt?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const { user, logout } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const notificationsQuery = useQuery({
    queryKey: ['notifications', 'unread-badge', user?.id],
    queryFn: () => notificationsApi.list({ isRead: false, limit: 1 }),
    enabled: Boolean(user),
    refetchInterval: 15_000,
  });

  const unreadCount = notificationsQuery.data?.unreadCount ?? 0;
  const navGroups = user ? getNavGroupsForRole(user.role) : [];

  const handleSignOut = async () => {
    await logout();
    navigate('/login');
  };

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-surface-panel px-4 py-5">
      <div>
        <Link
          to="/"
          onClick={() => setMobileMenuOpen(false)}
          className="flex items-center gap-2.5 px-2 pb-5"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-control bg-accent text-accent-contrast">
            <Pill aria-hidden="true" className="h-5 w-5" />
          </span>
          <span>
            <span className="block text-emphasis text-primary">FlowFarmaa</span>
            <span className="block text-caption text-tertiary">Outpatient pharmacy</span>
          </span>
        </Link>

        <nav aria-label="Main navigation" className="space-y-6">
          {navGroups.map((group) => (
            <div key={group.heading}>
              <p className="px-2.5 pb-2 text-caption text-tertiary">{group.heading}</p>
              <ul className="space-y-1">
                {group.items.map((item) => (
                  <li key={item.to}>
                    <NavLink
                      to={item.to}
                      end={item.end}
                      onClick={() => setMobileMenuOpen(false)}
                      className={({ isActive }) =>
                        [
                          'flex min-h-[36px] items-center justify-between rounded-control px-2.5 py-2 text-body transition-colors duration-150 ease-out',
                          isActive
                            ? 'bg-accent-subtle font-medium text-accent'
                            : 'text-secondary hover:bg-surface-subtle hover:text-primary',
                        ].join(' ')
                      }
                    >
                      <span className="flex items-center gap-2.5">
                        {item.icon}
                        <span>{item.label}</span>
                      </span>
                      {item.to === '/notifications' && unreadCount > 0 ? (
                        <span className="min-w-[16px] rounded-full bg-danger px-1.5 text-center text-caption font-semibold tabular-nums text-danger-contrast">
                          {unreadCount}
                        </span>
                      ) : null}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
      </div>

      <div className="space-y-3 border-t border-border pt-4">
        {user ? (
          <div className="rounded-control bg-surface-subtle px-3 py-2.5">
            <p className="truncate text-emphasis text-primary">{user.fullName}</p>
            <p className="mt-0.5 truncate text-caption text-secondary">
              {USER_ROLE[user.role]}
              {user.medicalRecordNumber ? `, ${user.medicalRecordNumber}` : ''}
            </p>
          </div>
        ) : null}
        <p className="px-1 text-caption text-tertiary">
          Educational portfolio system. All data is fictional and is not for clinical decisions.
        </p>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-surface-page text-body text-primary">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-control focus:bg-accent focus:px-3 focus:py-2 focus:text-accent-contrast"
      >
        Skip to content
      </a>

      <aside className="hidden w-[232px] shrink-0 border-r border-border lg:block">
        <div className="sticky top-0 h-screen overflow-y-auto">{sidebarContent}</div>
      </aside>

      {mobileMenuOpen ? (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/40"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-72 max-w-[85vw] border-r border-border bg-surface-panel">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close navigation menu"
              className="absolute right-3 top-4 rounded-control p-1.5 text-secondary hover:bg-surface-subtle"
            >
              <X aria-hidden="true" className="h-5 w-5" />
            </button>
            {sidebarContent}
          </aside>
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 border-b border-border bg-surface-panel">
          <div className="flex items-center justify-between gap-4 px-4 py-2 sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open navigation menu"
                className="rounded-control border border-border p-2 text-secondary hover:bg-surface-subtle lg:hidden"
              >
                <Menu aria-hidden="true" className="h-4 w-4" />
              </button>
              <span className="truncate text-emphasis text-primary">FlowFarmaa</span>
            </div>

            <div className="flex items-center gap-2">
              <Link
                to="/notifications"
                aria-label={`Notifications, ${unreadCount} unread`}
                className="relative rounded-control border border-border p-2 text-secondary hover:bg-surface-subtle"
              >
                <Bell aria-hidden="true" className="h-4 w-4" />
                {unreadCount > 0 ? (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-danger px-1 text-caption font-semibold tabular-nums text-danger-contrast">
                    {unreadCount}
                  </span>
                ) : null}
              </Link>

              <button
                type="button"
                onClick={toggleTheme}
                aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
                className="rounded-control border border-border p-2 text-secondary hover:bg-surface-subtle"
              >
                {isDark ? (
                  <Sun aria-hidden="true" className="h-4 w-4" />
                ) : (
                  <Moon aria-hidden="true" className="h-4 w-4" />
                )}
              </button>

              {isSandboxMode() ? (
                <button
                  type="button"
                  onClick={() => {
                    resetSandboxState();
                    void queryClient.invalidateQueries();
                  }}
                  className="inline-flex items-center gap-1 rounded-control border border-border px-2.5 py-1.5 text-caption text-secondary hover:bg-surface-subtle"
                >
                  <RotateCcw aria-hidden="true" className="h-3.5 w-3.5" />
                  Reset demo
                </button>
              ) : null}

              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="inline-flex items-center gap-1.5 rounded-control border border-border px-3 py-1.5 text-caption text-secondary hover:bg-surface-subtle"
              >
                <LogOut aria-hidden="true" className="h-4 w-4" />
                <span className="hidden sm:inline">Sign out</span>
              </button>
            </div>
          </div>
          <DemoBar />
        </header>

        <main id="main" className="flex-1 px-4 py-6 sm:px-6">
          <PageHeader title={title} subtitle={subtitle} updatedAt={updatedAt} actions={actions} />
          {children}
        </main>
      </div>
    </div>
  );
}
