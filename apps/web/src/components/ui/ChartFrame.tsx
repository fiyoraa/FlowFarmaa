import type { ReactNode } from 'react';

export interface ChartFrameProps {
  title: string;
  /** One line saying what the chart covers: "Last 6 hours". */
  subtitle?: string;
  /** The plot: a chart, a chart and its state, or a replacement message. */
  children: ReactNode;
  /** One sentence of the chart's conclusion, required by DESIGN.md section 9. */
  summary: string;
  /** A control that changes what the chart shows, at the right of the title. */
  action?: ReactNode;
  /** The plot height. Defaults to 56 (224 px), a 2:1 feel inside a wide panel. */
  plotClassName?: string;
  className?: string;
}

/**
 * The wrapper every chart uses, per DESIGN.md section 8. A title, an optional
 * subtitle, the plot, and a text summary underneath so the chart stays readable
 * without hover and the conclusion is stated, not implied.
 */
export function ChartFrame({
  title,
  subtitle,
  children,
  summary,
  action,
  plotClassName = 'h-56',
  className = '',
}: ChartFrameProps) {
  const headingId = `${title.replace(/\W+/g, '-').toLowerCase()}-chart-title`;

  return (
    <section
      aria-labelledby={headingId}
      className={['panel-surface flex min-w-0 flex-col p-4 sm:p-6', className].join(' ')}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 id={headingId} className="text-section-title text-primary">
            {title}
          </h2>
          {subtitle ? <p className="mt-1 text-caption text-secondary">{subtitle}</p> : null}
        </div>
        {action ? <div className="shrink-0">{action}</div> : null}
      </div>

      <div className={['mt-4 w-full min-w-0', plotClassName].join(' ')}>{children}</div>

      <p className="mt-3 text-caption text-secondary">{summary}</p>
    </section>
  );
}
