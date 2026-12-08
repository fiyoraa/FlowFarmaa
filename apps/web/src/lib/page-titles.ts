/**
 * One page name per route, used by the navigation, the page title, the browser
 * tab and the tests. See docs/design-system.md section 8.
 */

export const APP_NAME = 'FlowFarmaa';

export interface RouteTitleRule {
  /** A pathname pattern where `:param` matches one segment. */
  pattern: string;
  title: string;
  /** Set when the page overrides the title once it knows the record. */
  overriddenByPage?: boolean;
}

export const ROUTE_TITLES: RouteTitleRule[] = [
  // The root route redirects by role, so it only needs a title while it resolves.
  { pattern: '/', title: 'Home' },
  { pattern: '/login', title: 'Sign in' },
  { pattern: '/register', title: 'Register' },
  { pattern: '/pharmacist', title: 'Prescription queue' },
  {
    pattern: '/pharmacist/prescriptions/:id',
    title: 'Prescription',
    overriddenByPage: true,
  },
  { pattern: '/pharmacist/pickups', title: 'Counter pickups' },
  { pattern: '/admin/dashboard', title: 'Analytics' },
  { pattern: '/admin/cold-chain', title: 'Cold chain' },
  { pattern: '/admin/drugs', title: 'Drug formulary' },
  { pattern: '/admin/batches', title: 'Inventory' },
  { pattern: '/admin/ledger', title: 'Stock ledger' },
  { pattern: '/admin/pickup', title: 'Counters and slots' },
  { pattern: '/patient', title: 'My prescriptions' },
  { pattern: '/doctor', title: 'My prescriptions' },
  { pattern: '/doctor/new', title: 'New prescription' },
  { pattern: '/notifications', title: 'Notifications' },
  { pattern: '/dev/components', title: 'Component gallery' },
];

function matches(pattern: string, pathname: string): boolean {
  const patternParts = pattern.split('/').filter(Boolean);
  const pathParts = pathname.split('/').filter(Boolean);
  if (patternParts.length !== pathParts.length) return false;
  return patternParts.every((part, index) => part.startsWith(':') || part === pathParts[index]);
}

/** "Analytics. FlowFarmaa" for the pathname, falling back to the app name. */
export function titleForPath(pathname: string): string {
  const rule = ROUTE_TITLES.find((candidate) => matches(candidate.pattern, pathname));
  return rule ? `${rule.title}. ${APP_NAME}` : APP_NAME;
}

/** Formats and applies a document title: "Prescription queue. FlowFarmaa". */
export function setDocumentTitle(title: string): void {
  document.title = `${title}. ${APP_NAME}`;
}
