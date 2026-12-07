import { useState, type ReactNode } from 'react';

/*
 * The page header in the app shell. The title matches the navigation label
 * exactly, the subtitle says what the page covers, and a "Updated 14:02" stamp
 * replaces any sentence about polling.
 */

export interface PageHeaderProps {
  title: string;
  subtitle?: string;
  /** Shown on auto-refreshing screens. Pass a preformatted time such as "14:02". */
  updatedAt?: string;
  /** The one action for this view, placed where the eye ends up. */
  actions?: ReactNode;
}

export function PageHeader({ title, subtitle, updatedAt, actions }: PageHeaderProps) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 pb-4">
      <div className="min-w-0">
        <h1 className="text-page-title text-primary">{title}</h1>
        {subtitle ? <p className="mt-0.5 text-caption text-secondary">{subtitle}</p> : null}
      </div>
      <div className="flex items-center gap-3">
        {updatedAt ? (
          <span className="tabular-nums text-caption text-tertiary">Updated {updatedAt}</span>
        ) : null}
        {actions}
      </div>
    </div>
  );
}

const DEMO_BAR_DISMISSED_KEY = 'flowfarmaa_demo_bar_dismissed';

function readDismissed(): boolean {
  try {
    return window.sessionStorage.getItem(DEMO_BAR_DISMISSED_KEY) === 'true';
  } catch {
    return false;
  }
}

/**
 * A 32 px dismissible strip, once per session, with one sentence. It never holds
 * a control: the simulation control lives on Analytics and Cold chain, and reset
 * demo lives in the user menu.
 */
export function DemoBar() {
  const [dismissed, setDismissed] = useState(readDismissed);

  if (dismissed) return null;

  return (
    <div className="flex h-8 items-center justify-between gap-3 border-b border-border bg-surface-subtle px-4 text-caption text-secondary sm:px-6">
      <p>Demo mode. All data is fictional and stays in your browser.</p>
      <button
        type="button"
        className="rounded-control px-2 py-0.5 text-caption font-medium text-secondary hover:bg-surface-page"
        aria-label="Dismiss the demo notice"
        onClick={() => {
          setDismissed(true);
          try {
            window.sessionStorage.setItem(DEMO_BAR_DISMISSED_KEY, 'true');
          } catch {
            // Ignore storage failures in restricted browser modes.
          }
        }}
      >
        Dismiss
      </button>
    </div>
  );
}
