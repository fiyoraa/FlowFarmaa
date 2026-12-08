import type { ReactNode } from 'react';

export type SpotIllustration = 'vial' | 'blister' | 'thermometer' | 'clipboard';

/**
 * Simple geometric spot illustrations built from pharmacy objects, per
 * DESIGN.md section 8. Ink and ice only, 1.5 px line weight, no mascots and no
 * stock art. Drawn inline so there is no image request and no dependency.
 */
export function EmptyStateArt({ kind = 'vial' }: { kind?: SpotIllustration }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 48 48"
      className="h-12 w-12 text-ink"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {kind === 'vial' ? (
        <>
          <rect x="17" y="6" width="14" height="36" rx="4" />
          <path d="M17 18h14" />
          <path d="M20 12h8" />
          <path d="M21 24h6v12h-6z" className="fill-ice-subtle stroke-ice" />
        </>
      ) : null}
      {kind === 'blister' ? (
        <>
          <rect x="6" y="13" width="36" height="22" rx="3" />
          <circle cx="15" cy="24" r="3.5" className="stroke-ice" />
          <circle cx="24" cy="24" r="3.5" className="stroke-ice" />
          <circle cx="33" cy="24" r="3.5" />
        </>
      ) : null}
      {kind === 'thermometer' ? (
        <>
          <path d="M21 8a3 3 0 0 1 6 0v19a5 5 0 1 1-6 0z" />
          <path d="M24 17v13" className="stroke-ice" />
          <path d="M31 13h6M31 19h4" />
        </>
      ) : null}
      {kind === 'clipboard' ? (
        <>
          <rect x="10" y="9" width="28" height="33" rx="3" />
          <path d="M19 9V7h10v2" />
          <path d="M16 20h16M16 26h16M16 32h10" className="stroke-ice" />
        </>
      ) : null}
    </svg>
  );
}

export interface EmptyStateProps {
  /** What is missing, in one sentence. */
  title: string;
  /** When it will appear, in one sentence. */
  description: string;
  /** At most one action. */
  action?: ReactNode;
  illustration?: SpotIllustration;
  className?: string;
}

/**
 * One sentence about what is missing, one about when it will appear, at most
 * one action, and a geometric spot illustration in ink and ice.
 */
export function EmptyState({
  title,
  description,
  action,
  illustration = 'vial',
  className = '',
}: EmptyStateProps) {
  return (
    <div
      className={[
        'flex flex-col items-center gap-2 rounded-panel border border-border bg-surface-panel px-6 py-10 text-center',
        className,
      ].join(' ')}
    >
      <EmptyStateArt kind={illustration} />
      <h3 className="mt-1 text-emphasis text-primary">{title}</h3>
      <p className="max-w-md text-body text-secondary">{description}</p>
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}
