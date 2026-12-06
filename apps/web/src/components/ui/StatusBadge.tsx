import type {
  AllergySeverity,
  BatchStatus,
  InteractionSeverity,
  LedgerMovementType,
  PickupBookingStatus,
  PrescriptionStatus,
} from '../../api/types';

type Variant = 'slate' | 'teal' | 'sky' | 'indigo' | 'amber' | 'rose' | 'emerald';

const VARIANT_CLASSES: Record<Variant, string> = {
  slate:
    'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  teal: 'bg-teal-50 text-teal-800 border-teal-200 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-800',
  sky: 'bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800',
  indigo:
    'bg-indigo-50 text-indigo-800 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800',
  amber:
    'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
  rose: 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800',
  emerald:
    'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
};

const PRESCRIPTION_LABELS: Record<PrescriptionStatus, { label: string; variant: Variant }> = {
  SUBMITTED: { label: 'Submitted', variant: 'sky' },
  VERIFIED: { label: 'Verified', variant: 'indigo' },
  PREPARING: { label: 'Preparing', variant: 'amber' },
  READY: { label: 'Ready for pickup', variant: 'teal' },
  DISPENSED: { label: 'Dispensed', variant: 'emerald' },
  NEEDS_ATTENTION: { label: 'Needs attention', variant: 'rose' },
  REJECTED: { label: 'Rejected', variant: 'rose' },
  CANCELLED: { label: 'Cancelled', variant: 'slate' },
  EXPIRED: { label: 'Expired', variant: 'slate' },
};

const BATCH_LABELS: Record<BatchStatus, { label: string; variant: Variant }> = {
  AVAILABLE: { label: 'Available', variant: 'emerald' },
  QUARANTINED: { label: 'Quarantined', variant: 'rose' },
  EXPIRED: { label: 'Expired', variant: 'amber' },
  DEPLETED: { label: 'Depleted', variant: 'slate' },
};

const BOOKING_LABELS: Record<PickupBookingStatus, { label: string; variant: Variant }> = {
  CONFIRMED: { label: 'Confirmed', variant: 'teal' },
  CHECKED_IN: { label: 'Checked in', variant: 'indigo' },
  COMPLETED: { label: 'Completed', variant: 'emerald' },
  CANCELLED: { label: 'Cancelled', variant: 'slate' },
  NO_SHOW: { label: 'No show', variant: 'amber' },
};

const SEVERITY_LABELS: Record<
  AllergySeverity | InteractionSeverity,
  { label: string; variant: Variant }
> = {
  MILD: { label: 'Mild', variant: 'slate' },
  MINOR: { label: 'Minor', variant: 'slate' },
  MODERATE: { label: 'Moderate', variant: 'amber' },
  SEVERE: { label: 'Severe', variant: 'rose' },
  MAJOR: { label: 'Major', variant: 'rose' },
};

const LEDGER_LABELS: Record<LedgerMovementType, { label: string; variant: Variant }> = {
  RECEIVE: { label: 'Receive', variant: 'emerald' },
  RESERVE: { label: 'Reserve', variant: 'indigo' },
  RELEASE: { label: 'Release', variant: 'sky' },
  DISPENSE: { label: 'Dispense', variant: 'teal' },
  ADJUST: { label: 'Adjust', variant: 'amber' },
  DISCARD: { label: 'Discard', variant: 'rose' },
};

export function Badge({ label, variant = 'slate' }: { label: string; variant?: Variant }) {
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium ${VARIANT_CLASSES[variant]}`}
    >
      {label}
    </span>
  );
}

export function PrescriptionStatusBadge({ status }: { status: PrescriptionStatus }) {
  const cfg = PRESCRIPTION_LABELS[status];
  return <Badge label={cfg.label} variant={cfg.variant} />;
}

export function BatchStatusBadge({ status }: { status: BatchStatus }) {
  const cfg = BATCH_LABELS[status];
  return <Badge label={cfg.label} variant={cfg.variant} />;
}

export function BookingStatusBadge({ status }: { status: PickupBookingStatus }) {
  const cfg = BOOKING_LABELS[status];
  return <Badge label={cfg.label} variant={cfg.variant} />;
}

export function SeverityBadge({ severity }: { severity: AllergySeverity | InteractionSeverity }) {
  const cfg = SEVERITY_LABELS[severity];
  return <Badge label={cfg.label} variant={cfg.variant} />;
}

export function LedgerMovementBadge({ type }: { type: LedgerMovementType }) {
  const cfg = LEDGER_LABELS[type];
  return <Badge label={cfg.label} variant={cfg.variant} />;
}
