/**
 * Chart colours.
 *
 * Recharts draws with literal colours, so this is one of only two files allowed
 * to hold a hex value (the other is styles/tokens.css). Every chart in the app
 * imports from here so charts use at most three hues plus neutrals, with danger
 * red reserved for out-of-range data. See docs/design-system.md section 6
 * (ChartFrame) and DESIGN.md section 9.
 *
 * The values mirror the light-theme tokens. Charts sit on surface-panel, which is
 * the same white in the light theme whether or not the page is dark, because
 * panel and page swap together. Read the title, axis labels and summary from CSS
 * tokens, never from here.
 */

export const CHART_COLORS = {
  /** Neutral context: gridlines, axis lines, non-focused series. */
  grid: '#D9DDE5',
  axis: '#656D7B',
  /** The main series. */
  series: '#1F4FD8',
  /** A second series, only when the comparison needs it. */
  seriesSecondary: '#7A8496',
  /** Out-of-range data and excursion bands. */
  danger: '#B42318',
  /** Quiet safe band behind a temperature line. */
  safeBand: '#E6F4EC',
  /** Neutral band and reference areas that are not a safety range. */
  referenceBand: '#EEF0F4',
} as const;

/** Recharts wants plain objects for tooltip and legend styles too. */
export const CHART_LABEL_STYLE = {
  fill: CHART_COLORS.axis,
  fontSize: 12,
  fontFamily: '"IBM Plex Sans", system-ui, sans-serif',
} as const;
