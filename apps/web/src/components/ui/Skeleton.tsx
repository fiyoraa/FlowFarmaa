/** A quiet placeholder that keeps the layout stable while data loads. */
export function Skeleton({
  className = '',
  count = 1,
}: {
  className?: string;
  count?: number;
}) {
  return (
    <div aria-hidden="true" className="flex flex-col gap-2">
      {Array.from({ length: count }, (_, index) => (
        <div
          key={index}
          className={[
            'h-4 rounded-control bg-surface-subtle motion-safe:animate-pulse',
            className,
          ].join(' ')}
        />
      ))}
    </div>
  );
}
