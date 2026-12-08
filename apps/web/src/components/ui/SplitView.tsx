import type { ReactNode } from 'react';

export interface SplitViewProps {
  /** The list column. */
  list: ReactNode;
  /** The detail column. */
  detail: ReactNode;
  /** Accessible name for the two-pane region. */
  label: string;
  /** Width of the list column, clamped to the contract in DESIGN.md section 7.1. */
  className?: string;
}

/**
 * List and detail with independent scroll, per DESIGN.md section 7.1.
 *
 * Layout contract: at 1100 px and up the list column is 400 to 480 px and the
 * detail takes the rest with a 560 px minimum. Below 1100 px the parent decides
 * to open the detail in a drawer instead and does not render this. Both panes
 * scroll on their own, and the shell's header and chips stay put.
 */
export function SplitView({ list, detail, label, className = '' }: SplitViewProps) {
  return (
    <div
      role="group"
      aria-label={label}
      className={[
        'grid min-h-0 grid-cols-[minmax(400px,480px)_minmax(560px,1fr)] items-start gap-4',
        className,
      ].join(' ')}
    >
      <div className="min-w-0 overflow-hidden panel-surface">{list}</div>
      <div className="min-w-0 overflow-hidden panel-surface">{detail}</div>
    </div>
  );
}
