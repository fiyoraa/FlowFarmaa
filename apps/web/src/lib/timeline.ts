import type { PrescriptionStatus } from '../api/types';

/**
 * Turns a prescription's status and timestamps into the five patient steps.
 *
 * Kept out of the component file so the component module exports only the
 * component, which keeps React Fast Refresh working. The order is the workflow
 * in docs/business-rules.md, not a display choice.
 */

export interface TimelineStep {
  status: PrescriptionStatus;
  /** The moment this step was reached, or null if it has not happened. */
  at: string | null;
}

const ORDER: PrescriptionStatus[] = ['SUBMITTED', 'VERIFIED', 'PREPARING', 'READY', 'DISPENSED'];

/** How far a step has advanced, given a status that stops the flow early. */
const STOP_STATUSES = new Set<PrescriptionStatus>([
  'NEEDS_ATTENTION',
  'REJECTED',
  'CANCELLED',
  'EXPIRED',
]);

export function buildTimeline(rx: {
  status: PrescriptionStatus;
  submittedAt: string;
  verifiedAt?: string | null;
  preparingAt?: string | null;
  readyAt?: string | null;
  dispensedAt?: string | null;
}): { steps: TimelineStep[]; currentIndex: number; stopped: boolean } {
  const times: Record<string, string | null> = {
    SUBMITTED: rx.submittedAt,
    VERIFIED: rx.verifiedAt ?? null,
    PREPARING: rx.preparingAt ?? null,
    READY: rx.readyAt ?? null,
    DISPENSED: rx.dispensedAt ?? null,
  };

  const steps = ORDER.map((status) => ({ status, at: times[status] ?? null }));
  const stopped = STOP_STATUSES.has(rx.status);

  if (stopped) {
    // A stopped prescription keeps the furthest step it actually reached.
    const reached = steps.reduce((acc, step, index) => (step.at ? index : acc), 0);
    return { steps, currentIndex: reached, stopped: true };
  }

  const currentIndex = Math.max(0, ORDER.indexOf(rx.status));
  return { steps, currentIndex, stopped: false };
}
