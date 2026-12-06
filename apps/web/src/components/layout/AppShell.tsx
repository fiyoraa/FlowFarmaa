import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bell,
  Boxes,
  CalendarClock,
  ClipboardList,
  FilePlus2,
  FlaskConical,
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
import { resetSandboxState, triggerSandboxFridgeExcursion } from '../../api/demo-sandbox';
import { notificationsApi } from '../../api/endpoints';
import type { UserRole } from '../../api/types';
import { useAuth } from '../../contexts/AuthContext';
import { useTheme } from '../../contexts/ThemeContext';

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

const ROLE_LABELS: Record<UserRole, string> = {
  DOCTOR: 'Doctor',
  PHARMACIST: 'Pharmacist',
  PHARMACY_ADMIN: 'Pharmacy Admin',
  PATIENT: 'Patient',
};

function getNavGroupsForRole(role: UserRole): NavGroup[] {
  switch (role) {
    case 'DOCTOR':
      return [
        {
          heading: 'Clinical Prescribing',
          items: [
            {
              to: '/doctor',
              label: 'My Prescriptions',
              icon: <ClipboardList className="h-4 w-4" />,
              end: true,
            },
            {
              to: '/doctor/new',
              label: 'New Prescription',
              icon: <FilePlus2 className="h-4 w-4" />,
            },
            { to: '/notifications', label: 'Notifications', icon: <Bell className="h-4 w-4" /> },
          ],
        },
      ];

    case 'PHARMACIST':
      return [
        {
          heading: 'Dispensary Desk',
          items: [
            {
              to: '/pharmacist',
              label: 'Prescription Queue',
              icon: <ClipboardList className="h-4 w-4" />,
              end: true,
            },
            {
              to: '/pharmacist/pickups',
              label: 'Counter Pickups',
              icon: <UserCheck className="h-4 w-4" />,
            },
            { to: '/notifications', label: 'Notifications', icon: <Bell className="h-4 w-4" /> },
          ],
        },
      ];

    case 'PATIENT':
      return [
        {
          heading: 'Patient Portal',
          items: [
            {
              to: '/patient',
              label: 'My Prescriptions',
              icon: <ClipboardList className="h-4 w-4" />,
              end: true,
            },
            { to: '/notifications', label: 'Notifications', icon: <Bell className="h-4 w-4" /> },
          ],
        },
      ];

    case 'PHARMACY_ADMIN':
      return [
        {
          heading: 'Admin Operations',
          items: [
            {
              to: '/admin/dashboard',
              label: 'Analytics Dashboard',
              icon: <LayoutDashboard className="h-4 w-4" />,
            },
            {
              to: '/admin/cold-chain',
              label: 'Cold Chain & Excursions',
              icon: <ThermometerSnowflake className="h-4 w-4" />,
            },
            { to: '/admin/drugs', label: 'Drug Formulary', icon: <Pill className="h-4 w-4" /> },
            {
              to: '/admin/batches',
              label: 'Inventory & Batches',
              icon: <Boxes className="h-4 w-4" />,
            },
            { to: '/admin/ledger', label: 'Stock Ledger', icon: <History className="h-4 w-4" /> },
            {
              to: '/admin/pickup',
              label: 'Counters & Slots',
              icon: <CalendarClock className="h-4 w-4" />,
            },
          ],
        },
        {
          heading: 'Dispensary Queue',
          items: [
            {
              to: '/pharmacist',
              label: 'Prescription Queue',
              icon: <ShieldCheck className="h-4 w-4" />,
              end: true,
            },
            {
              to: '/pharmacist/pickups',
              label: 'Counter Pickups',
              icon: <UserCheck className="h-4 w-4" />,
            },
            { to: '/notifications', label: 'Notifications', icon: <Bell className="h-4 w-4" /> },
          ],
        },
      ];
  }
}

export function AppShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  const { user, logout } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const sandboxActive = isSandboxMode();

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
    <div className="flex h-full flex-col justify-between bg-white px-4 py-5 dark:bg-[#131D1D]">
      <div>
        <Link
          to="/"
          onClick={() => setMobileMenuOpen(false)}
          className="flex items-center gap-2.5 px-2 pb-5"
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-600 text-white dark:bg-teal-500 dark:text-slate-950">
            <Pill className="h-5 w-5" />
          </div>
          <div>
            <span className="block text-base font-bold tracking-tight text-slate-900 dark:text-white">
              FlowFarmaa
            </span>
            <span className="block text-xs text-slate-500 dark:text-slate-400">
              Outpatient Pharmacy
            </span>
          </div>
        </Link>

        <nav aria-label="Main navigation" className="space-y-6">
          {navGroups.map((group) => (
            <div key={group.heading}>
              <p className="px-2.5 pb-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
                {group.heading}
              </p>
              <ul className="space-y-1">
                {group.items.map((item) => (
                  <li key={item.to}>
                    <NavLink
                      to={item.to}
                      end={item.end}
                      onClick={() => setMobileMenuOpen(false)}
                      className={({ isActive }) =>
                        `flex items-center justify-between rounded-lg px-2.5 py-2 text-sm font-medium transition-colors ${
                          isActive
                            ? 'bg-teal-50 text-teal-800 dark:bg-teal-950/70 dark:text-teal-300'
                            : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-[#1A2828] dark:hover:text-white'
                        }`
                      }
                    >
                      <span className="flex items-center gap-2.5">
                        {item.icon}
                        <span>{item.label}</span>
                      </span>
                      {item.to === '/notifications' && unreadCount > 0 ? (
                        <span className="rounded-full bg-rose-600 px-1.5 py-0.5 text-[11px] font-semibold text-white">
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

      <div className="space-y-3 border-t border-slate-200 pt-4 dark:border-[#1E2E2E]">
        {user ? (
          <div className="rounded-lg bg-slate-50 px-3 py-2.5 dark:bg-[#0D1414]">
            <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
              {user.fullName}
            </p>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
              {ROLE_LABELS[user.role]}
              {user.medicalRecordNumber ? ` · ${user.medicalRecordNumber}` : ''}
            </p>
          </div>
        ) : null}
        <p className="px-1 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
          Educational portfolio system with fictional data only. Not for real clinical decisions.
        </p>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#F6F8F7] text-slate-900 dark:bg-[#0D1414] dark:text-slate-100">
      {/* Desktop sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-slate-200 lg:block dark:border-[#1E2E2E]">
        <div className="sticky top-0 h-screen overflow-y-auto">{sidebarContent}</div>
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileMenuOpen ? (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/50"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-72 max-w-[85vw] border-r border-slate-200 bg-white dark:border-[#1E2E2E] dark:bg-[#131D1D]">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close navigation menu"
              className="absolute right-3 top-4 rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
            >
              <X className="h-5 w-5" />
            </button>
            {sidebarContent}
          </aside>
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur dark:border-[#1E2E2E] dark:bg-[#131D1D]/95">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open navigation menu"
                className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 lg:hidden dark:border-[#243636] dark:text-slate-300 dark:hover:bg-[#1A2828]"
              >
                <Menu className="h-4 w-4" />
              </button>
              <div className="min-w-0">
                <h1 className="truncate text-lg font-semibold text-slate-900 dark:text-white">
                  {title}
                </h1>
                {subtitle ? (
                  <p className="truncate text-xs text-slate-600 dark:text-slate-400">{subtitle}</p>
                ) : null}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Link
                to="/notifications"
                aria-label={`Notifications (${unreadCount} unread)`}
                className="relative rounded-lg border border-slate-200 p-2 text-slate-700 hover:bg-slate-100 dark:border-[#243636] dark:text-slate-300 dark:hover:bg-[#1A2828]"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 ? (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white">
                    {unreadCount}
                  </span>
                ) : null}
              </Link>

              <button
                type="button"
                onClick={toggleTheme}
                aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
                className="rounded-lg border border-slate-200 p-2 text-slate-700 hover:bg-slate-100 dark:border-[#243636] dark:text-slate-300 dark:hover:bg-[#1A2828]"
              >
                {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>

              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:border-[#243636] dark:text-slate-200 dark:hover:bg-[#1A2828]"
              >
                <LogOut className="h-4 w-4" />
                <span className="hidden sm:inline">Sign out</span>
              </button>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">
          {sandboxActive ? (
            <div className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-200 bg-sky-50 px-4 py-2.5 text-xs text-sky-900 dark:border-sky-900/60 dark:bg-sky-950/30 dark:text-sky-200">
              <div className="flex items-center gap-2">
                <FlaskConical className="h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400" />
                <span>
                  <strong>Static Portfolio Sandbox Mode:</strong> running client-side without a live
                  backend (ideal for GitHub Pages preview).
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    triggerSandboxFridgeExcursion();
                    void queryClient.invalidateQueries();
                  }}
                  className="rounded-md border border-rose-300 bg-white px-2.5 py-1 font-semibold text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:bg-[#0D1414] dark:text-rose-300"
                >
                  Simulate Fridge A1 Excursion
                </button>
                <button
                  type="button"
                  onClick={() => {
                    resetSandboxState();
                    void queryClient.invalidateQueries();
                  }}
                  className="inline-flex items-center gap-1 rounded-md border border-sky-300 bg-white px-2.5 py-1 font-medium text-sky-800 hover:bg-sky-100 dark:border-sky-800 dark:bg-[#0D1414] dark:text-sky-200"
                >
                  <RotateCcw className="h-3 w-3" /> Reset Demo
                </button>
              </div>
            </div>
          ) : null}
          {children}
        </main>
      </div>
    </div>
  );
}
