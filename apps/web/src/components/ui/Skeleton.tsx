/** A quiet placeholder that keeps the layout stable while data loads. */
export function Skeleton({
  className = '',
  count = 1,
  shimmer = true,
}: {
  className?: string;
  count?: number;
  /** Off inside a table body where a sheen would read as movement. */
  shimmer?: boolean;
}) {
  return (
    <div aria-hidden="true" className="flex flex-col gap-2">
      {Array.from({ length: count }, (_, index) => (
        <div
          key={index}
          className={[
            'h-4 rounded-control bg-surface-subtle',
            shimmer ? 'skeleton-shimmer' : '',
            className,
          ].join(' ')}
        />
      ))}
    </div>
  );
}
