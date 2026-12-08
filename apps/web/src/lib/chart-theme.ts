/**
 * Chart colours (DESIGN.md v2 thermal language).
 *
 * Recharts needs literals. Values mirror light-theme tokens on surface-panel.
 */

export const CHART_COLORS = {
  grid: '#DCE3EC',
  axis: '#5B687E',
  /** Live data trace. */
  series: '#0A9DBF',
  seriesSecondary: '#7F8CA1',
  danger: '#B3261E',
  safeBand: '#DDF4FA',
  referenceBand: '#E9EEF5',
  ink: '#0F1B2D',
} as const;

export const CHART_LABEL_STYLE = {
  fill: CHART_COLORS.axis,
  fontSize: 12,
  fontFamily: '"IBM Plex Sans", system-ui, sans-serif',
} as const;
