import { Check, CircleAlert, CircleDot } from 'lucide-react';
import type { PrescriptionStatus } from '../../api/types';
import { formatClock } from '../../lib/format';
import { PRESCRIPTION_STATUS } from '../../lib/labels';
import { buildTimeline } from '../../lib/timeline';

/**
 * The patient tracker from DESIGN.md section 7.3.
 *
 * Five stages with the current stage emphasized, and a progress line that
 * fills toward it. The current stage is stated in text, not only by colour.
 * Below `sm` the tracker is a vertical list of rows so a phone never scrolls
 * sideways; from `sm` up the same steps lay out in a row with a line between
 * them. Every step keeps a 44 px touch height on a phone.
 */

export interface PrescriptionTimelineProps {
  status: PrescriptionStatus;
  submittedAt: string;
  verifiedAt?: string | null;
  preparingAt?: string | null;
  readyAt?: string | null;
  dispensedAt?: string | null;
}

export function PrescriptionTimeline(props: PrescriptionTimelineProps) {
  const { steps, currentIndex, stopped } = buildTimeline(props);
  const currentLabel = PRESCRIPTION_STATUS[props.status].label;
  // The line fills to the current step: the progress a patient can see at a glance.
  const progressPercent = stopped ? 0 : (currentIndex / (steps.length - 1)) * 100;

  return (
    <div>
      <div className="relative sm:pb-1">
        {/* The progress line sits behind the step markers, hidden at phone width. */}
        <div aria-hidden="true" className="absolute left-[11px] right-[11px] top-3 hidden h-0.5 bg-surface-subtle sm:block">
          <div
            className="meter-fill h-full bg-ok"
            style={{ width: `${Math.max(0, Math.min(100, progressPercent))}%` }}
          />
        </div>

        <ol aria-label="Prescription progress" className="relative space-y-0 sm:flex sm:gap-1">
          {steps.map((step, index) => {
            const reached = Boolean(step.at);
            const isCurrent = !stopped && index === currentIndex;
            const skipped = stopped && index > currentIndex;
            const label = PRESCRIPTION_STATUS[step.status].label;

            return (
              <li
                key={step.status}
                className="flex min-h-[44px] flex-1 items-start gap-3 py-2 sm:min-h-0 sm:flex-col sm:gap-1 sm:py-0"
                aria-current={isCurrent ? 'step' : undefined}
              >
                <span
                  className={[
                    'relative z-10 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-caption font-medium',
                    isCurrent
                      ? 'border-action bg-action text-action-contrast'
                      : reached
                        ? 'border-ok bg-ok-subtle text-ok'
                        : 'border-border bg-surface-panel text-tertiary',
                  ].join(' ')}
                >
                  {reached && !isCurrent ? (
                    <Check aria-hidden="true" className="h-3.5 w-3.5" />
                  ) : isCurrent ? (
                    <CircleDot aria-hidden="true" className="h-3.5 w-3.5" />
                  ) : (
                    index + 1
                  )}
                </span>

                <span className="min-w-0 sm:mt-1">
                  <span
                    className={[
                      'block text-body sm:text-caption',
                      isCurrent
                        ? 'font-semibold text-primary'
                        : reached && !skipped
                          ? 'text-primary'
                          : 'text-tertiary',
                    ].join(' ')}
                  >
                    {label}
                    {isCurrent ? <span className="font-normal text-secondary"> (now)</span> : null}
                  </span>
                  <span className="block tabular-nums text-caption text-tertiary">
                    {step.at ? formatClock(step.at) : skipped ? 'Not reached' : 'Not yet'}
                  </span>
                </span>
              </li>
            );
          })}
        </ol>
      </div>

      {stopped ? (
        <p className="mt-2 flex items-start gap-2 text-caption text-danger">
          <CircleAlert aria-hidden="true" className="mt-1 h-3.5 w-3.5 shrink-0" />
          <span>This prescription stopped at {currentLabel.toLowerCase()}.</span>
        </p>
      ) : null}
    </div>
  );
}
