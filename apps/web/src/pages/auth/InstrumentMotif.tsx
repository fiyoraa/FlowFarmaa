/**
 * A quiet instrument motif for the sign-in brand panel.
 *
 * A thermal strip and a short temperature trace drawn in SVG, in ink and ice.
 * It is decoration with a purpose: it shows, in one glance, what this product
 * watches. It carries no data and is hidden from assistive technology.
 */
export function InstrumentMotif() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 320 220"
      className="my-8 w-full max-w-sm"
      fill="none"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {/* Thermometer body and bulb. */}
      <g className="stroke-ice">
        <rect x="18" y="18" width="16" height="150" rx="8" />
        <circle cx="26" cy="184" r="16" />
        <line x1="26" y1="52" x2="26" y2="172" strokeWidth={6} />
      </g>

      {/* Scale ticks. */}
      <g className="stroke-ink-muted" strokeWidth={1}>
        {[40, 70, 100, 130, 160].map((y) => (
          <line key={y} x1="44" y1={y} x2={y % 60 === 40 ? '58' : '52'} y2={y} />
        ))}
      </g>

      {/* The trace: a calm line that dips and returns, with a marked latest point. */}
      <g>
        <rect x="80" y="60" width="220" height="90" rx="4" className="fill-ice-subtle stroke-none" />
        <path
          d="M80 118 L110 114 L140 112 L170 118 L200 96 L230 84 L260 92 L290 104 L300 108"
          className="stroke-ice"
          strokeWidth={2}
        />
        <circle cx="300" cy="108" r="3" className="fill-ice stroke-none" />
      </g>

      {/* Baseline. */}
      <line x1="80" y1="178" x2="300" y2="178" className="stroke-ink-line" strokeWidth={1} />
    </svg>
  );
}
