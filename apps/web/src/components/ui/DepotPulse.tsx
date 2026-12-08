import { TriangleAlert, CircleAlert, Check } from 'lucide-react';
import { Link } from 'react-router-dom';

export interface DepotPulseItem {
  /** The figure that leads the item: the count. */
  count: number;
  /** One plain phrase: "over target", "open excursion". */
  label: string;
  to: string;
  severity: 'danger' | 'warn';
}

export interface DepotPulseProps {
  items: DepotPulseItem[];
  /** What to say when every count is zero. */
  calmLabel?: string;
  className?: string;
}

/**
 * The depot pulse from DESIGN.md section 4.4.
 *
 * A compact, always-visible group in the top bar showing live counts. It is
 * quiet at zero and rises in intensity with the count. Every item links to the
 * screen that fixes it, and each carries an icon plus text so the state never
 * rests on colour.
 */
export function DepotPulse({ items, calmLabel = 'All clear', className = '' }: DepotPulseProps) {
  if (items.length === 0) {
    return (
      <span
        className={['inline-flex items-center gap-1.5 rounded-control px-2 py-1 text-caption text-secondary', className].join(' ')}
      >
        <Check aria-hidden="true" className="h-3.5 w-3.5 text-ok" />
        {calmLabel}
      </span>
    );
  }

  return (
    <ul aria-label="Depot status" className={['flex items-center gap-1', className].join(' ')}>
      {items.map((item) => {
        const Icon = item.severity === 'danger' ? CircleAlert : TriangleAlert;
        return (
          <li key={`${item.to}-${item.label}`}>
            <Link
              to={item.to}
              className={[
                'inline-flex items-center gap-1.5 rounded-control border px-2 py-1 text-caption font-medium',
                'transition-colors duration-fast ease-out-token',
                item.severity === 'danger'
                  ? 'border-danger text-danger hover:bg-danger-subtle'
                  : 'border-warn text-warn hover:bg-warn-subtle',
              ].join(' ')}
            >
              <Icon aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
              <span className="tabular-nums font-semibold">{item.count}</span>
              <span className="hidden sm:inline">{item.label}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
