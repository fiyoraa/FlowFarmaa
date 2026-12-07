import { Info, OctagonAlert, TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';

export type BannerFamily = 'ok' | 'warn' | 'danger' | 'info';

const BANNER_CLASSES: Record<BannerFamily, string> = {
  ok: 'border-ok bg-ok-subtle text-ok',
  warn: 'border-warn bg-warn-subtle text-warn',
  danger: 'border-danger bg-danger-subtle text-danger',
  info: 'border-border-strong bg-surface-subtle text-secondary',
};

const BANNER_ICONS = {
  ok: Info,
  warn: TriangleAlert,
  danger: OctagonAlert,
  info: Info,
} as const;

export interface InlineBannerProps {
  family?: BannerFamily;
  /** One sentence. Danger banners state the block, the cause, then the next step. */
  children: ReactNode;
  action?: ReactNode;
  className?: string;
}

/** A full-width callout inside the content column. Never holds developer notes. */
export function InlineBanner({
  family = 'danger',
  children,
  action,
  className = '',
}: InlineBannerProps) {
  const Icon = BANNER_ICONS[family];

  return (
    <div
      role={family === 'danger' ? 'alert' : 'status'}
      className={[
        'flex items-start justify-between gap-3 rounded-panel border p-3 text-body',
        BANNER_CLASSES[family],
        className,
      ].join(' ')}
    >
      <div className="flex items-start gap-2">
        <Icon aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
        <div>{children}</div>
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}
