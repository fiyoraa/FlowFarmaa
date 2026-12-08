export interface LiveDotProps {
  /** The word beside the dot. "Live" on real-time data, "Updated 14:02" otherwise. */
  label: string;
  tone?: 'ice' | 'ok' | 'danger';
  className?: string;
}

const TONE_CLASS = {
  ice: 'bg-ice',
  ok: 'bg-ok',
  danger: 'bg-danger',
} as const;

/**
 * A small dot with a soft pulse and a text label. The pulse marks real-time
 * data only, and the label means the dot is never the only signal.
 */
export function LiveDot({ label, tone = 'ice', className = '' }: LiveDotProps) {
  return (
    <span className={['inline-flex items-center gap-1.5 text-caption text-secondary', className].join(' ')}>
      <span aria-hidden="true" className="relative flex h-1.5 w-1.5">
        <span
          className={['live-pulse absolute inset-0 rounded-full', TONE_CLASS[tone]].join(' ')}
        />
      </span>
      <span className="tabular-nums">{label}</span>
    </span>
  );
}
