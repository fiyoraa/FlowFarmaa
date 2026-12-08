export interface StockBarProps {
  available: number;
  onHand: number;
  /** When set, the reserved portion is drawn in a second tone. */
  reserved?: number;
  className?: string;
}

/**
 * A small bar showing available stock against what the batch holds.
 *
 * The bar is context: the numbers stay in their own columns, right aligned and
 * tabular. It carries no status colour; the status column says the state in
 * words.
 */
export function StockBar({ available, onHand, reserved = 0, className = '' }: StockBarProps) {
  const total = Math.max(0, onHand);
  const availablePercent = total > 0 ? Math.min(100, Math.max(0, (available / total) * 100)) : 0;
  const reservedPercent = total > 0 ? Math.min(100 - availablePercent, Math.max(0, (reserved / total) * 100)) : 0;

  return (
    <span
      aria-hidden="true"
      className={['flex h-1.5 w-16 overflow-hidden rounded-full bg-surface-subtle', className].join(' ')}
    >
      <span className="h-full bg-ok" style={{ width: `${availablePercent}%` }} />
      <span className="h-full bg-ice" style={{ width: `${reservedPercent}%` }} />
    </span>
  );
}
