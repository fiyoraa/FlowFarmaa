import { CircleAlert, TriangleAlert } from 'lucide-react';
import { slaStateFor, type SlaState } from '../../lib/sla';

export interface SlaMeterProps {
  elapsedMinutes: number;
  targetMinutes: number;
  /** Defaults to 80 percent of target, per docs/design-system.md section 6. */
  nearThresholdRatio?: number;
  /** Hide the text line where the row already states the time. */
  showText?: boolean;
  className?: string;
}

const FILL_CLASS: Record<SlaState, string> = {
  within: 'bg-ok',
  near: 'bg-warn',
  over: 'bg-danger',
};

/**
 * The SLA meter from DESIGN.md section 4.4.
 *
 * A slim bar that fills toward the target time, with a target tick. It turns
 * amber near the limit and red past it, and an over-target bar carries a hatch
 * so the state survives grayscale. The text is always present beside it:
 * "72 min, 42 over target". Colour never carries the meaning alone.
 */
export function SlaMeter({
  elapsedMinutes,
  targetMinutes,
  nearThresholdRatio = 0.8,
  showText = true,
  className = '',
}: SlaMeterProps) {
  const state = slaStateFor(elapsedMinutes, targetMinutes, nearThresholdRatio);
  const ratio = targetMinutes > 0 ? elapsedMinutes / targetMinutes : 1;
  // Past the target the bar keeps growing, but slowly, so the overflow stays readable.
  const fillPercent =
    state === 'over'
      ? Math.min(100, 100 - 40 / (ratio + 0.4))
      : Math.min(100, Math.round(ratio * 100));

  const difference = targetMinutes - elapsedMinutes;
  const text =
    state === 'over'
      ? `${elapsedMinutes} min, ${Math.abs(difference)} over target`
      : state === 'near'
        ? `${elapsedMinutes} min, ${difference} min left`
        : `${elapsedMinutes} min, ${difference} min to spare`;

  return (
    <div className={className}>
      <div
        role="img"
        aria-label={`${text}. Target ${targetMinutes} min`}
        className={[
          'relative h-1.5 w-full overflow-hidden rounded-full',
          state === 'over' ? 'hatch-danger' : 'meter-track',
        ].join(' ')}
      >
        <span
          className={['meter-fill absolute inset-y-0 left-0 rounded-full', FILL_CLASS[state]].join(' ')}
          style={{ width: `${fillPercent}%` }}
        />
        {/* The target tick sits at the end of the track: the moment the SLA is missed. */}
        <span
          aria-hidden="true"
          className="absolute inset-y-[-2px] right-0 w-0.5 bg-border-strong"
        />
      </div>

      {showText ? (
        <span
          className={[
            'mt-1 inline-flex items-center gap-1 tabular-nums text-caption',
            state === 'over' ? 'text-danger' : state === 'near' ? 'text-warn' : 'text-secondary',
          ].join(' ')}
        >
          {state === 'over' ? (
            <CircleAlert aria-hidden="true" className="h-3 w-3 shrink-0" />
          ) : state === 'near' ? (
            <TriangleAlert aria-hidden="true" className="h-3 w-3 shrink-0" />
          ) : null}
          {text}
        </span>
      ) : (
        <span className="sr-only">{text}</span>
      )}
    </div>
  );
}
