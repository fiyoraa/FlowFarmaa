import type { ReactNode, ThHTMLAttributes, TdHTMLAttributes } from 'react';

/*
 * Records are tables. Sticky header, 40 px rows, no zebra striping, numbers right
 * aligned, identifiers in mono, and the empty state lives inside the body rather
 * than as a detached box. Under 900 px the table scrolls in its own container.
 */

export function DataTable({
  children,
  label,
  className = '',
}: {
  children: ReactNode;
  /** Accessible name for the table, for example "Inventory batches". */
  label: string;
  className?: string;
}) {
  return (
    <div className="-mx-1 overflow-x-auto px-1">
      <table
        aria-label={label}
        className={['w-full border-collapse text-body', className].join(' ')}
      >
        {children}
      </table>
    </div>
  );
}

export function THead({ children }: { children: ReactNode }) {
  return <thead className="bg-surface-subtle">{children}</thead>;
}

export function TBody({ children }: { children: ReactNode }) {
  return <tbody>{children}</tbody>;
}

export function Tr({
  children,
  className = '',
  interactive = false,
}: {
  children: ReactNode;
  className?: string;
  interactive?: boolean;
}) {
  return (
    <tr
      className={[
        'h-10 border-b border-border',
        interactive ? 'cursor-pointer transition-colors duration-150 ease-out hover:bg-surface-subtle' : '',
        className,
      ].join(' ')}
    >
      {children}
    </tr>
  );
}

export function Th({
  children,
  numeric = false,
  className = '',
  ...rest
}: ThHTMLAttributes<HTMLTableCellElement> & { numeric?: boolean }) {
  return (
    <th
      scope="col"
      className={[
        'sticky top-0 z-10 whitespace-nowrap border-b border-border bg-surface-subtle px-3 py-2',
        'text-caption font-medium text-secondary',
        numeric ? 'text-right' : 'text-left',
        className,
      ].join(' ')}
      {...rest}
    >
      {children}
    </th>
  );
}

export function Td({
  children,
  numeric = false,
  mono = false,
  className = '',
  ...rest
}: TdHTMLAttributes<HTMLTableCellElement> & { numeric?: boolean; mono?: boolean }) {
  return (
    <td
      className={[
        'px-3 py-2 align-middle',
        numeric ? 'text-right tabular-nums' : 'text-left',
        mono ? 'font-mono text-caption' : '',
        className,
      ].join(' ')}
      {...rest}
    >
      {children}
    </td>
  );
}

/** Inside the body, one row, one sentence. */
export function TableEmptyRow({ colSpan, children }: { colSpan: number; children: ReactNode }) {
  return (
    <tr>
      <td colSpan={colSpan} className="px-3 py-10 text-center text-body text-tertiary">
        {children}
      </td>
    </tr>
  );
}
