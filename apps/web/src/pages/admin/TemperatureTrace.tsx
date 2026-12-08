import type { ExcursionEvent, TemperatureLog } from '../../api/types';
import { chartTimeLabel, type ChartPalette } from '../../lib/chart-theme';

export interface TemperatureTraceProps {
  /** Readings in chronological order, oldest first. */
  readings: TemperatureLog[];
  minSafe: number;
  maxSafe: number;
  palette: ChartPalette;
  /** The open excursion, hatched behind the period it covers. */
  excursion: ExcursionEvent | null;
}

const WIDTH = 720;
const HEIGHT = 240;
const PAD = { top: 16, right: 56, bottom: 28, left: 40 };

/**
 * The live temperature trace, drawn as inline SVG.
 *
 * Ice line with an area fill, a quiet safe band, and hatched danger where the
 * reading is out of range. The excursion period is shaded and labeled directly
 * on the plot, and the safe-range limits are labeled at the right edge. Drawn
 * once on mount; reduced motion shows the final state because nothing animates
 * except a one-pass draw.
 */
export function TemperatureTrace({ readings, minSafe, maxSafe, palette, excursion }: TemperatureTraceProps) {
  if (readings.length === 0) {
    return <p className="flex h-full items-center justify-center text-caption text-tertiary">No readings yet.</p>;
  }

  const values = readings.map((reading) => reading.temperatureCelsius);
  const rawMin = Math.min(minSafe, ...values);
  const rawMax = Math.max(maxSafe, ...values);
  const domainMin = Math.floor(rawMin) - 1;
  const domainMax = Math.ceil(rawMax) + 1;

  const times = readings.map((reading) => new Date(reading.recordedAt).getTime());
  const start = times[0]!;
  const end = times[times.length - 1]!;
  const span = Math.max(1, end - start);

  const plotW = WIDTH - PAD.left - PAD.right;
  const plotH = HEIGHT - PAD.top - PAD.bottom;

  const x = (t: number) => PAD.left + ((t - start) / span) * plotW;
  const y = (v: number) => PAD.top + (1 - (v - domainMin) / (domainMax - domainMin)) * plotH;

  const linePath = readings
    .map((reading, index) => `${index === 0 ? 'M' : 'L'}${x(times[index]!).toFixed(1)},${y(reading.temperatureCelsius).toFixed(1)}`)
    .join(' ');

  const areaPath = `${linePath} L${x(end).toFixed(1)},${(PAD.top + plotH).toFixed(1)} L${x(start).toFixed(1)},${(PAD.top + plotH).toFixed(1)} Z`;

  const safeTop = y(maxSafe);
  const safeBottom = y(minSafe);

  // The excursion window: from its start to the newest reading, clipped to the plot.
  const excursionStart = excursion ? Math.max(start, new Date(excursion.startedAt).getTime()) : null;
  const excursionX = excursionStart !== null ? x(excursionStart) : null;
  const excursionWidth = excursionX !== null ? x(end) - excursionX : 0;

  const tickCount = 4;
  const yTicks = Array.from({ length: tickCount + 1 }, (_, index) => domainMin + ((domainMax - domainMin) / tickCount) * index);
  const xTicks = Array.from({ length: 5 }, (_, index) => start + (span / 4) * index);

  const areaFillId = 'trace-fill';

  return (
    <svg
      role="img"
      aria-label={`Temperature trace over ${readings.length} readings, safe range ${minSafe} to ${maxSafe} degrees`}
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      className="h-full w-full"
      preserveAspectRatio="none"
    >
      <defs>
        <linearGradient id={areaFillId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={palette.series} stopOpacity={0.28} />
          <stop offset="100%" stopColor={palette.series} stopOpacity={0} />
        </linearGradient>
        <pattern id="trace-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="6" stroke={palette.excursionFill} strokeWidth="2" strokeOpacity="0.28" />
        </pattern>
      </defs>

      {/* Safe band sits under everything. */}
      <rect
        x={PAD.left}
        y={safeTop}
        width={plotW}
        height={Math.max(0, safeBottom - safeTop)}
        fill={palette.safeBand}
      />

      {/* The out-of-range period, hatched rather than only tinted. */}
      {excursionX !== null && excursionWidth > 0 ? (
        <>
          <rect x={excursionX} y={PAD.top} width={excursionWidth} height={plotH} fill="url(#trace-hatch)" />
          <line x1={excursionX} y1={PAD.top} x2={excursionX} y2={PAD.top + plotH} stroke={palette.danger} strokeWidth={1} strokeDasharray="3 3" />
          {excursionWidth > 90 ? (
            <text x={excursionX + 6} y={PAD.top + 12} fill={palette.danger} fontSize={11} fontWeight={600}>
              Out of range
            </text>
          ) : null}
        </>
      ) : null}

      {/* Axis ticks: units in the header, four or five labels, no overlap. */}
      {yTicks.map((tick) => (
        <g key={tick}>
          <line x1={PAD.left} y1={y(tick)} x2={PAD.left + plotW} y2={y(tick)} stroke={palette.grid} strokeWidth={1} />
          <text x={PAD.left - 8} y={y(tick) + 4} textAnchor="end" fill={palette.axis} fontSize={11}>
            {tick}
          </text>
        </g>
      ))}
      {xTicks.map((tick) => (
        <text key={tick} x={x(tick)} y={HEIGHT - 8} textAnchor="middle" fill={palette.axis} fontSize={11}>
          {chartTimeLabel(new Date(tick).toISOString())}
        </text>
      ))}

      {/* Safe-range limits labeled at the right edge, quieter than the data. */}
      <text x={PAD.left + plotW + 6} y={safeTop + 4} fill={palette.axis} fontSize={11}>
        {maxSafe}
      </text>
      <text x={PAD.left + plotW + 6} y={safeBottom + 4} fill={palette.axis} fontSize={11}>
        {minSafe}
      </text>

      {/* The trace and its area fill. */}
      <path d={areaPath} fill={`url(#${areaFillId})`} />
      <path d={linePath} fill="none" stroke={palette.series} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />

      {/* The latest point, marked. */}
      <circle cx={x(end)} cy={y(values[values.length - 1]!)} r={3} fill={palette.series} />
    </svg>
  );
}
