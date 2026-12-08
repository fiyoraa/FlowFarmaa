import { Check, CircleAlert, OctagonAlert, TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import type { AllergySeverity, InteractionSeverity } from '../../api/types';
import {
  ALLERGY_SEVERITY,
  INTERACTION_SEVERITY,
  type BadgeFamily,
} from '../../lib/labels';

/* Four status families replace the seven-hue palette. Every status label and
 * family comes from src/lib/labels.ts; no screen maps an enum itself. */

const FAMILY_CLASSES: Record<BadgeFamily, string> = {
  ok: 'bg-ok-subtle text-ok',
  warn: 'bg-warn-subtle text-warn',
  danger: 'bg-danger-subtle text-danger',
  neutral: 'bg-surface-subtle text-secondary',
};

const FAMILY_ICONS: Record<BadgeFamily, ReactNode> = {
  ok: <Check aria-hidden="true" className="h-3 w-3 shrink-0" />,
  warn: <TriangleAlert aria-hidden="true" className="h-3 w-3 shrink-0" />,
  danger: <OctagonAlert aria-hidden="true" className="h-3 w-3 shrink-0" />,
  neutral: null,
};

export interface StatusBadgeProps {
  family?: BadgeFamily;
  /** The human label. Never a raw enum value. */
  children: ReactNode;
  /** Status is never colour alone, so the default includes a shape. */
  showIcon?: boolean;
  className?: string;
}

/** Compact status pill: optional icon, label, subtle background, 24 px tall. */
export function StatusBadge({
  family = 'neutral',
  children,
  showIcon = true,
  className = '',
}: StatusBadgeProps) {
  const icon = showIcon ? FAMILY_ICONS[family] : null;

  return (
    <span
      className={[
        'inline-flex h-6 items-center gap-1 rounded-control px-3 text-caption font-medium',
        FAMILY_CLASSES[family],
        className,
      ].join(' ')}
    >
      {icon}
      {children}
    </span>
  );
}

export interface AttentionBadgeProps {
  /** What the risk is: Allergy, Interaction, Controlled, Cold chain. */
  label: string;
  severity?: 'warn' | 'danger';
}

/** A risk badge on a queue row. Always carries its label, never an icon alone. */
export function AttentionBadge({ label, severity = 'danger' }: AttentionBadgeProps) {
  const Icon = severity === 'danger' ? CircleAlert : TriangleAlert;
  return (
    <span
      className={[
        'inline-flex h-6 items-center gap-1 rounded-control px-2 text-caption font-medium',
        severity === 'danger' ? 'bg-danger-subtle text-danger' : 'bg-warn-subtle text-warn',
      ].join(' ')}
    >
      <Icon aria-hidden="true" className="h-3 w-3 shrink-0" />
      {label}
    </span>
  );
}

/* -------------------------------------------------------------------------- */
/* Severity                                                                    */
/* -------------------------------------------------------------------------- */

/* -------------------------------------------------------------------------- */
/* Enum badges                                                                 */
/* -------------------------------------------------------------------------- */

export function SeverityBadge({ severity }: { severity: AllergySeverity | InteractionSeverity }) {
  const entry =
    severity === 'MILD' || severity === 'MODERATE' || severity === 'SEVERE'
      ? ALLERGY_SEVERITY[severity]
      : INTERACTION_SEVERITY[severity];
  return <StatusBadge family={entry.family}>{entry.label}</StatusBadge>;
}
