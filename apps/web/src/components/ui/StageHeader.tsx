import type { ReactNode } from 'react';

export interface StageHeaderProps {
  /** The stage name: Submitted, Verified, Preparing, Ready for pickup. */
  title: string;
  count: number;
  /** Sticky inside a scrolling grouped list. */
  sticky?: boolean;
}

/** Sticky header above a group of rows. The stage lives here, never as a badge. */
export function StageHeader({ title, count, sticky = true }: StageHeaderProps) {
  return (
    <div
      className={[
        'flex items-baseline justify-between border-b border-border bg-surface-page px-1 pb-2 pt-4',
        sticky ? 'sticky top-0 z-10' : '',
      ].join(' ')}
    >
      <h2 className="text-subsection-title text-primary">{title}</h2>
      <span className="tabular-nums text-caption text-tertiary">{count}</span>
    </div>
  );
}

export interface StageEmptyProps {
  /** One sentence. "Nothing in preparation." */
  children: ReactNode;
}

/** The line under an empty stage header. Never a card, never a gap. */
export function StageEmpty({ children }: StageEmptyProps) {
  return <p className="px-1 py-3 text-body text-tertiary">{children}</p>;
}
