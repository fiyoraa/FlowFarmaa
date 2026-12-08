export interface ThermalStripProps {
  value: number | null;
  min: number;
  max: number;
  /** The scale the strip draws, wider than the safe range so readings sit inside it. */
  scaleMin: number;
  scaleMax: number;
  /** Accessible name, for example "FRIDGE-A2 is 9.4 degrees, safe range 2 to 8". */
  label: string;
  className?: string;
}

/**
 * The thermal strip from DESIGN.md section 4.4.
 *
 * A horizontal scale with tick marks at the safe-range limits, labeled numbers,
 * and a marker for the live value. Region beyond the safe range is hatched in
 * danger, so an out-of-range reading reads as out of range in grayscale too.
 */
export function ThermalStrip({
  value,
  min,
  max,
  scaleMin,
  scaleMax,
  label,
  className = '',
}: ThermalStripProps) {
  const span = Math.max(0.1, scaleMax - scaleMin);
  const clamp = (candidate: number) => Math.min(scaleMax, Math.max(scaleMin, candidate));
  const percent = (candidate: number) => ((clamp(candidate) - scaleMin) / span) * 100;

  const safeStart = percent(min);
  const safeWidth = percent(max) - safeStart;
  const outOfRange = value !== null && (value < min || value > max);
  const markerPercent = value === null ? null : percent(value);

  return (
    <div className={className}>
      <div
        role="img"
        aria-label={label}
        className="relative h-8 w-full rounded-control bg-surface-subtle"
      >
        {/* Safe band: a quiet ice tint between the limits. */}
        <span
          aria-hidden="true"
          className="absolute inset-y-0 bg-ice-subtle"
          style={{ left: `${safeStart}%`, width: `${safeWidth}%` }}
        />
        {/* Cold and hot shoulders beyond the range. */}
        <span
          aria-hidden="true"
          className="hatch-danger absolute inset-y-0 left-0 rounded-l-control"
          style={{ width: `${safeStart}%` }}
        />
        <span
          aria-hidden="true"
          className="hatch-danger absolute inset-y-0 right-0 rounded-r-control"
          style={{ width: `${100 - (safeStart + safeWidth)}%` }}
        />

        {/* Tick marks at the safe-range limits. */}
        <span
          aria-hidden="true"
          className="absolute inset-y-0 w-px bg-border-strong"
          style={{ left: `${safeStart}%` }}
        />
        <span
          aria-hidden="true"
          className="absolute inset-y-0 w-px bg-border-strong"
          style={{ left: `${safeStart + safeWidth}%` }}
        />

        {/* The live marker. It moves when the value changes, not in a loop. */}
        {markerPercent !== null ? (
          <span
            aria-hidden="true"
            className={[
              'marker-move absolute top-1/2 h-5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-surface-panel',
              outOfRange ? 'bg-danger' : 'bg-ink',
            ].join(' ')}
            style={{ insetInlineStart: `${markerPercent}%` }}
          />
        ) : null}
      </div>

      <div className="relative mt-1 h-4 text-caption tabular-nums text-tertiary">
        <span className="absolute -translate-x-1/2" style={{ left: `${safeStart}%` }}>
          {min}
        </span>
        <span className="absolute -translate-x-1/2" style={{ left: `${safeStart + safeWidth}%` }}>
          {max}
        </span>
      </div>
    </div>
  );
}
