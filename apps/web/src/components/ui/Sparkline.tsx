export interface SparklineProps {
  values: Array<number | null>;
  /** Describes the series for assistive technology. */
  label: string;
  tone?: 'ice' | 'danger' | 'warn' | 'neutral';
  /** 2 px lines in a chart. Kept explicit so it scales with the wrapper. */
  width?: number;
  height?: number;
  className?: string;
}

const STROKE: Record<NonNullable<SparklineProps['tone']>, string> = {
  ice: 'stroke-ice',
  danger: 'stroke-danger',
  warn: 'stroke-warn',
  neutral: 'stroke-subtle',
};

const DOT: Record<NonNullable<SparklineProps['tone']>, string> = {
  ice: 'fill-ice',
  danger: 'fill-danger',
  warn: 'fill-warn',
  neutral: 'fill-subtle',
};

/**
 * A trend line with no axes and its latest point marked, per DESIGN.md
 * section 9. Drawn as inline SVG with viewBox scaling, so it needs no library
 * and stays crisp at any width. A trend is context: the figure beside it is
 * the fact.
 */
export function Sparkline({
  values,
  label,
  tone = 'ice',
  width = 120,
  height = 28,
  className = '',
}: SparklineProps) {
  const points = values.filter((value): value is number => value !== null);
  if (points.length < 2) {
    return <span className={['block h-7 w-[120px] text-caption text-tertiary', className].join(' ')} aria-label={label} role="img" />;
  }

  const min = Math.min(...points);
  const max = Math.max(...points);
  const range = max - min || 1;
  const padding = 2;
  const stepX = (width - padding * 2) / (points.length - 1);
  const coords = points.map((value, index) => ({
    x: padding + index * stepX,
    y: height - padding - ((value - min) / range) * (height - padding * 2),
  }));

  const path = coords.map((point, index) => `${index === 0 ? 'M' : 'L'}${point.x},${point.y}`).join(' ');
  const last = coords[coords.length - 1]!;

  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`0 0 ${width} ${height}`}
      className={['h-7 w-[120px] overflow-visible', className].join(' ')}
      preserveAspectRatio="none"
    >
      <path d={path} fill="none" strokeWidth={1.5} vectorEffect="non-scaling-stroke" className={STROKE[tone]} strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={last.x} cy={last.y} r={2} className={DOT[tone]} />
    </svg>
  );
}
