import { CircleAlert, TriangleAlert } from 'lucide-react';
import { slaStateFor } from '../../lib/sla';

export interface SlaIndicatorProps {
  elapsedMinutes: number;
  targetMinutes: number;
  /** Defaults to 80 percent of target, per docs/design-system.md section 6. */
  nearThresholdRatio?: number;
  className?: string;
}

/**
 * Elapsed time against target, stated in text: "72 min, 42 over target".
 * Over target is never colour alone: the line carries a danger icon, and the
 * row gets a left border from rowToneClassForSla in src/lib/sla.ts.
 */
export function SlaIndicator({
  elapsedMinutes,
  targetMinutes,
  nearThresholdRatio = 0.8,
  className = '',
}: SlaIndicatorProps) {
  const state = slaStateFor(elapsedMinutes, targetMinutes, nearThresholdRatio);
  const difference = targetMinutes - elapsedMinutes;

  if (state === 'over') {
    return (
      <span
        className={['inline-flex items-center gap-1 tabular-nums text-danger', className].join(' ')}
      >
        <CircleAlert aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
        {elapsedMinutes} min, {Math.abs(difference)} over target
      </span>
    );
  }

  if (state === 'near') {
    return (
      <span
        className={['inline-flex items-center gap-1 tabular-nums text-warn', className].join(' ')}
      >
        <TriangleAlert aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
        {elapsedMinutes} min, {difference} min left
      </span>
    );
  }

  return (
    <span className={['tabular-nums text-secondary', className].join(' ')}>
      {elapsedMinutes} min, {difference} min to spare
    </span>
  );
}
