/* eslint-disable react-refresh/only-export-components */
import { useQuery } from '@tanstack/react-query';
import {
  Bell,
  Boxes,
  CalendarClock,
  ChevronsLeft,
  ChevronsRight,
  ClipboardList,
  Clock,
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
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { isSandboxMode } from '../../api/client';
import { resetSandboxState } from '../../api/demo-sandbox';
import { notificationsApi } from '../../api/endpoints';
import type { UserRole } from '../../api/types';
import { useAuth } from '../../contexts/AuthContext';
import { useTheme } from '../../contexts/ThemeContext';
import { USER_ROLE } from '../../lib/labels';
import { DemoBar } from '../ui/PageHeader';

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

/**
 * Navigation per role. Each label is exactly the page name in
 * docs/design-system.md section 8, so the sidebar, the h1 and the browser tab
 * never disagree. Each role sees only its own pages, grouped by job.
 */
export function getNavGroupsForRole(role: UserRole): NavGroup[] {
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

const SIDEBAR_STORAGE_KEY = 'flowfarmaa_sidebar_collapsed';

function readCollapsed(): boolean {
  try {
    return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

/** The account menu. Holds sign out and, in the demo, a way back to a clean state. */
function UserMenu({ onSignOut }: { onSignOut: () => void }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);

  if (!user) return null;

  const initials = user.fullName
    .split(' ')
    .map((part) => part[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase();

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Account menu for ${user.fullName}`}
        className="pressable flex h-9 items-center gap-2 rounded-control border border-border px-2 text-secondary hover:bg-surface-subtle hover:text-primary"
      >
        <span
          aria-hidden="true"
          className="flex h-6 w-6 items-center justify-center rounded-full bg-action-subtle text-caption font-semibold text-action"
        >
          {initials}
        </span>
        <span className="hidden max-w-[9rem] truncate text-caption sm:block">{user.fullName}</span>
      </button>

      {open ? (
        <div
          role="menu"
          aria-label="Account"
          className="overlay-surface overlay-enter absolute right-0 top-full z-30 mt-1 w-60 py-1"
        >
          <div className="border-b border-border px-3 py-2">
            <p className="truncate text-emphasis text-primary">{user.fullName}</p>
            <p className="truncate text-caption text-secondary">
              {USER_ROLE[user.role]}
              {user.medicalRecordNumber ? `, ${user.medicalRecordNumber}` : ''}
            </p>
          </div>

          {isSandboxMode() ? (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                resetSandboxState();
                void queryClient.invalidateQueries();
                setOpen(false);
              }}
              className="flex w-full items-center gap-2 px-3 py-2 text-left text-body text-secondary hover:bg-surface-subtle hover:text-primary"
            >
              <RotateCcw aria-hidden="true" className="h-4 w-4" />
              Reset demo
            </button>
          ) : null}

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onSignOut();
            }}
            className="flex w-full items-center gap-2 px-3 py-2 text-left text-body text-secondary hover:bg-surface-subtle hover:text-primary"
          >
            <LogOut aria-hidden="true" className="h-4 w-4" />
            Sign out
          </button>
        </div>
      ) : null}
    </div>
  );
}

function SearchTrigger({ onOpen }: { onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex h-9 items-center gap-2 rounded-control border border-border px-3 text-caption text-secondary hover:bg-surface-subtle hover:text-primary"
      aria-label="Search or jump to"
    >
      <span className="hidden items-center gap-2 sm:flex">
        <span>Search or jump to</span>
      </span>
      <kbd className="inline-flex items-center rounded border border-border px-1 text-caption text-tertiary">
        Ctrl K
      </kbd>
    </button>
  );
}

export interface AppShellProps {
  title: string;
  subtitle?: string;
  updatedAt?: string;
  actions?: ReactNode;
  children: ReactNode;
  /** Content spans edge to edge when a screen owns its own split layout. */
  wide?: boolean;
  /** The depot pulse content, rendered in the top bar on wide screens. */
  pulse?: ReactNode;
  /** Opens the command palette. */
  onSearch?: () => void;
}

export function AppShell({
  title,
  subtitle,
  updatedAt,
  actions,
  children,
  wide = false,
  pulse,
  onSearch,
}: AppShellProps) {
  const { user, logout } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(readCollapsed);

  const notificationsQuery = useQuery({
    queryKey: ['notifications', 'unread-badge', user?.id],
    queryFn: () => notificationsApi.list({ isRead: false, limit: 1 }),
    enabled: Boolean(user),
    refetchInterval: 15_000,
  });

  const unreadCount = notificationsQuery.data?.unreadCount ?? 0;
  const navGroups = user ? getNavGroupsForRole(user.role) : [];

  useEffect(() => {
    try {
      window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(collapsed));
    } catch {
      // Ignore storage errors in restricted browser modes.
    }
  }, [collapsed]);

  const handleSignOut = async () => {
    await logout();
    navigate('/login');
  };

  const sidebarContent = (isCollapsed: boolean) => (
    <div className="flex h-full flex-col justify-between bg-sidebar-gradient px-3 py-4">
      <div>
        <Link
          to="/"
          onClick={() => setMobileMenuOpen(false)}
          className="flex items-center gap-2.5 px-2 pb-5"
          aria-label="FlowFarmaa home"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-control bg-ink-active text-ice">
            <Pill aria-hidden="true" className="h-5 w-5" />
          </span>
          {isCollapsed ? null : (
            <span className="min-w-0">
              <span className="block truncate font-condensed text-emphasis text-ink-text">FlowFarmaa</span>
              <span className="block truncate text-caption text-ink-muted">Outpatient pharmacy</span>
            </span>
          )}
        </Link>

        <nav aria-label="Main navigation" className="space-y-5">
          {navGroups.map((group) => (
            <div key={group.heading}>
              {isCollapsed ? (
                <div aria-hidden="true" className="mx-2 mb-2 h-px bg-ink-line" />
              ) : (
                <p className="px-3 pb-1.5 text-caption text-ink-muted">{group.heading}</p>
              )}
              <ul className="space-y-0.5">
                {group.items.map((item) => (
                  <li key={item.to}>
                    <NavLink
                      to={item.to}
                      end={item.end}
                      onClick={() => setMobileMenuOpen(false)}
                      title={isCollapsed ? item.label : undefined}
                      className={({ isActive }) =>
                        [
                          'group/nav relative flex min-h-[40px] items-center rounded-control px-3 py-2 text-body',
                          'transition-colors duration-fast ease-out-token',
                          isCollapsed ? 'justify-center' : 'justify-between',
                          isActive
                            ? 'bg-ink-active font-medium text-ink-text'
                            : 'text-ink-muted hover:bg-ink-active/60 hover:text-ink-text',
                        ].join(' ')
                      }
                    >
                      {({ isActive }) => (
                        <>
                          {isActive ? (
                            <span
                              aria-hidden="true"
                              className="absolute inset-y-1.5 left-0 w-0.5 rounded-full bg-ice"
                            />
                          ) : null}
                          <span className={['flex min-w-0 items-center gap-3', isCollapsed ? '' : 'flex-1'].join(' ')}>
                            {item.icon}
                            {isCollapsed ? null : <span className="truncate">{item.label}</span>}
                          </span>
                          {!isCollapsed && item.to === '/notifications' && unreadCount > 0 ? (
                            <span className="min-w-[16px] rounded-full bg-danger px-1.5 text-center text-caption font-semibold tabular-nums text-danger-contrast">
                              {unreadCount}
                            </span>
                          ) : null}
                        </>
                      )}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
      </div>

      <div className={isCollapsed ? 'flex justify-center' : ''}>
        <button
          type="button"
          onClick={() => setCollapsed((value) => !value)}
          aria-label={collapsed ? 'Expand the navigation' : 'Collapse the navigation'}
          className={[
            'mb-3 flex items-center gap-2 rounded-control px-2 py-1.5 text-caption text-ink-muted hover:bg-ink-active/60 hover:text-ink-text',
            isCollapsed ? 'justify-center' : 'w-full justify-start',
          ].join(' ')}
        >
          {collapsed ? (
            <ChevronsRight aria-hidden="true" className="h-4 w-4" />
          ) : (
            <>
              <ChevronsLeft aria-hidden="true" className="h-4 w-4" />
              <span>Collapse</span>
            </>
          )}
        </button>
        {isCollapsed ? null : (
          <p className="border-t border-ink-line px-2 pt-3 text-caption text-ink-muted">
            Educational system. All data is fictional and not for clinical decisions.
          </p>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-surface-page text-body text-primary">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-control focus:bg-action focus:px-3 focus:py-2 focus:text-action-contrast"
      >
        Skip to content
      </a>

      <aside
        className={[
          'hidden shrink-0 border-r border-ink-line transition-[width] duration-base ease-out-token lg:block',
          collapsed ? 'w-16' : 'w-60',
        ].join(' ')}
      >
        <div className="sticky top-0 h-screen overflow-y-auto">{sidebarContent(collapsed)}</div>
      </aside>

      {mobileMenuOpen ? (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0"
            style={{ backgroundColor: 'var(--scrim)' }}
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-64 max-w-[85vw] border-r border-ink-line">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close navigation menu"
              className="absolute right-3 top-4 rounded-control p-2 text-ink-muted hover:bg-ink-active"
            >
              <X aria-hidden="true" className="h-5 w-5" />
            </button>
            {sidebarContent(false)}
          </aside>
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 border-b border-border bg-surface-panel">
          <DemoBar />
          <div className="flex h-14 items-center justify-between gap-3 px-4 sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open navigation menu"
                className="rounded-control border border-border p-2 text-secondary hover:bg-surface-subtle lg:hidden"
              >
                <Menu aria-hidden="true" className="h-4 w-4" />
              </button>
              <PageHeading title={title} subtitle={subtitle} />
            </div>

            <div className="flex items-center gap-2">
              <div className="hidden xl:block">{pulse}</div>
              <SearchTrigger onOpen={onSearch ?? (() => undefined)} />

              <Link
                to="/notifications"
                aria-label={
                  unreadCount > 0 ? `Notifications, ${unreadCount} unread` : 'Notifications, none unread'
                }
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

              <UserMenu onSignOut={() => void handleSignOut()} />
            </div>
          </div>
        </header>

        {pulse ? <div className="border-b border-border bg-surface-panel px-4 py-2 sm:px-6 xl:hidden">{pulse}</div> : null}

        <main id="main" className={['flex-1 px-4 py-6 sm:px-6', user?.role === 'PATIENT' ? 'pb-24 lg:pb-6' : ''].join(' ')}>
          {/*
            The key restarts the short route fade on every navigation. The
            animation ends at transform: none, so fixed children keep the
            viewport as their containing block once it has finished.
          */}
          <div key={pathname} className={['route-enter', wide ? 'w-full' : 'mx-auto w-full max-w-[1440px]'].join(' ')}>
            <PageHeaderRow updatedAt={updatedAt} actions={actions} />
            {children}
          </div>
        </main>

        {user?.role === 'PATIENT' ? (
          <nav
            aria-label="Patient sections"
            className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-surface-panel lg:hidden"
          >
            <ul className="mx-auto flex max-w-md">
              {navGroups.flatMap((group) => group.items).map((item) => (
                <li key={item.to} className="flex-1">
                  <NavLink
                    to={item.to}
                    end={item.end}
                    className={({ isActive }) =>
                      [
                        'flex min-h-[56px] flex-col items-center justify-center gap-0.5 text-caption',
                        isActive ? 'font-medium text-action' : 'text-secondary',
                      ].join(' ')
                    }
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
        ) : null}
      </div>
    </div>
  );
}

/**
 * The h1 lives in the top bar, per DESIGN.md section 6.1. A long record title
 * truncates with a title attribute rather than pushing the controls away.
 */
function PageHeading({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <div className="min-w-0">
      <h1 title={title} className="truncate font-condensed text-page-title text-primary">
        {title}
      </h1>
      {subtitle ? <p className="truncate text-caption text-secondary">{subtitle}</p> : null}
    </div>
  );
}

function PageHeaderRow({ updatedAt, actions }: { updatedAt?: string; actions?: ReactNode }) {
  if (!updatedAt && !actions) return null;
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-3">
        {updatedAt ? (
          <span className="flex items-center gap-1.5 tabular-nums text-caption text-tertiary">
            <Clock aria-hidden="true" className="h-3 w-3" />
            Updated {updatedAt}
          </span>
        ) : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}
