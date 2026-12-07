import { Check, CircleAlert, OctagonAlert, TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import type {
  AllergySeverity,
  BatchStatus,
  InteractionSeverity,
  LedgerMovementType,
  PickupBookingStatus,
  PrescriptionStatus,
} from '../../api/types';
import {
  ALLERGY_SEVERITY,
  BATCH_STATUS,
  INTERACTION_SEVERITY,
  LEDGER_MOVEMENT,
  PICKUP_BOOKING_STATUS,
  PRESCRIPTION_STATUS,
  type BadgeFamily,
} from '../../lib/labels';

/*
 * Stage A: the four status families replace the seven-hue palette.
 *
 * The legacy exports at the bottom of this file keep the old call signatures so
 * the screens that have not been rebuilt yet still compile and still pass their
 * tests. Each one now reads its label and family from src/lib/labels.ts and maps
 * the old colour names onto the four families. Stages B to D delete the legacy
 * wrappers as each screen moves to StatusBadge.
 */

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
        'inline-flex h-6 items-center gap-1 rounded-control px-2.5 text-caption font-medium',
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
/* Legacy exports, kept only until stages B to D replace their call sites.     */
/* -------------------------------------------------------------------------- */

const LEGACY_VARIANT_TO_FAMILY: Record<string, BadgeFamily> = {
  slate: 'neutral',
  teal: 'ok',
  emerald: 'ok',
  amber: 'warn',
  sky: 'neutral',
  indigo: 'neutral',
  rose: 'danger',
};

export type LegacyBadgeVariant = 'slate' | 'teal' | 'sky' | 'indigo' | 'amber' | 'rose' | 'emerald';

/** @deprecated Use StatusBadge with a family from src/lib/labels.ts. */
export function Badge({
  label,
  variant = 'slate',
}: {
  label: string;
  variant?: LegacyBadgeVariant;
}) {
  return <StatusBadge family={LEGACY_VARIANT_TO_FAMILY[variant] ?? 'neutral'}>{label}</StatusBadge>;
}

/** @deprecated Stage headers replace this badge on the queue. */
export function PrescriptionStatusBadge({ status }: { status: PrescriptionStatus }) {
  const { label, family } = PRESCRIPTION_STATUS[status];
  return <StatusBadge family={family}>{label}</StatusBadge>;
}

export function BatchStatusBadge({ status }: { status: BatchStatus }) {
  const { label, family } = BATCH_STATUS[status];
  return <StatusBadge family={family}>{label}</StatusBadge>;
}

export function BookingStatusBadge({ status }: { status: PickupBookingStatus }) {
  const { label, family } = PICKUP_BOOKING_STATUS[status];
  return <StatusBadge family={family}>{label}</StatusBadge>;
}

export function SeverityBadge({ severity }: { severity: AllergySeverity | InteractionSeverity }) {
  const entry =
    severity === 'MILD' || severity === 'MODERATE' || severity === 'SEVERE'
      ? ALLERGY_SEVERITY[severity]
      : INTERACTION_SEVERITY[severity];
  return <StatusBadge family={entry.family}>{entry.label}</StatusBadge>;
}

export function LedgerMovementBadge({ type }: { type: LedgerMovementType }) {
  const { label, family } = LEDGER_MOVEMENT[type];
  return <StatusBadge family={family}>{label}</StatusBadge>;
}
