import type { ReactNode } from 'react';

export interface FilterChipProps {
  /** Human label, for example "Needs attention". Never a raw enum. */
  label: string;
  count?: number;
  selected?: boolean;
  onClick: () => void;
  /** A small dot in the status hue when the chip stands for a risk category. */
  dot?: 'warn' | 'danger';
}

/**
 * A labelled count that is also the filter. Chips carry no status background:
 * the dot is the only hue, and the count and label carry the meaning.
 */
export function FilterChip({ label, count, selected = false, onClick, dot }: FilterChipProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={[
        'inline-flex h-8 items-center gap-2 rounded-control px-3 text-body transition-colors duration-150 ease-out',
        selected
          ? 'bg-accent-subtle text-accent outline outline-1 outline-accent'
          : 'border border-border bg-surface-panel text-secondary hover:bg-surface-subtle',
      ].join(' ')}
    >
      {dot ? (
        <span
          aria-hidden="true"
          className={[
            'h-1.5 w-1.5 rounded-full',
            dot === 'danger' ? 'bg-danger' : 'bg-warn',
          ].join(' ')}
        />
      ) : null}
      <span>{label}</span>
      {typeof count === 'number' ? (
        <span className="tabular-nums font-semibold">{count}</span>
      ) : null}
    </button>
  );
}

export interface FilterChipRowProps {
  children: ReactNode;
  /** Names the group for screen readers, for example "Filter prescriptions". */
  label: string;
}

export function FilterChipRow({ children, label }: FilterChipRowProps) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap items-center gap-2">
      {children}
    </div>
  );
}
