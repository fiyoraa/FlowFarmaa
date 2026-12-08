import { Check, CircleAlert, CircleDot } from 'lucide-react';
import type { PrescriptionStatus } from '../../api/types';
import { formatClock } from '../../lib/format';
import { PRESCRIPTION_STATUS } from '../../lib/labels';
import { buildTimeline } from '../../lib/timeline';

/**
 * The five-step patient timeline.
 *
 * Below `sm` it is a vertical list of rows, so a phone never scrolls sideways to
 * read a status. From `sm` up the same steps lay out in a row. The current step
 * is stated in text, not only by colour, and every step keeps a 44 px touch
 * height on a phone.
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

  return (
    <div>
      <ol aria-label="Prescription progress" className="space-y-0 sm:flex sm:gap-1">
        {steps.map((step, index) => {
          const reached = Boolean(step.at);
          const isCurrent = !stopped && index === currentIndex;
          const label = PRESCRIPTION_STATUS[step.status].label;

          return (
            <li
              key={step.status}
              className="flex min-h-[44px] flex-1 items-start gap-3 py-2 sm:min-h-0 sm:flex-col sm:gap-1 sm:py-0"
              aria-current={isCurrent ? 'step' : undefined}
            >
              <span
                className={[
                  'flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-caption font-medium',
                  isCurrent
                    ? 'bg-accent text-accent-contrast'
                    : reached
                      ? 'bg-ok-subtle text-ok'
                      : 'border border-border bg-surface-panel text-tertiary',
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
                    isCurrent ? 'font-medium text-primary' : reached ? 'text-primary' : 'text-tertiary',
                  ].join(' ')}
                >
                  {label}
                  {isCurrent ? <span className="text-secondary"> (now)</span> : null}
                </span>
                <span className="block tabular-nums text-caption text-tertiary">
                  {step.at ? formatClock(step.at) : 'Not yet'}
                </span>
              </span>
            </li>
          );
        })}
      </ol>

      {stopped ? (
        <p className="mt-2 flex items-start gap-2 text-caption text-danger">
          <CircleAlert aria-hidden="true" className="mt-1 h-3.5 w-3.5 shrink-0" />
          <span>This prescription stopped at {currentLabel.toLowerCase()}.</span>
        </p>
      ) : null}
    </div>
  );
}
