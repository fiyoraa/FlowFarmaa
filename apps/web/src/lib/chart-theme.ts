/**
 * Chart colours (DESIGN.md v2 thermal language).
 *
 * Recharts needs literals. Values mirror the light-theme tokens on surface-panel
 * and the dark-theme tokens, so a chart reads the same in both themes.
 */

import { OPERATING_TIME_ZONE } from './format';

export type ChartPalette = {
  grid: string;
  axis: string;
  series: string;
  seriesSecondary: string;
  danger: string;
  warn: string;
  safeBand: string;
  excursionFill: string;
  referenceBand: string;
  ink: string;
  text: string;
  panel: string;
};

export const CHART_COLORS: ChartPalette = {
  grid: '#DCE3EC',
  axis: '#5B687E',
  /** Live data trace: the ice token. */
  series: '#0A9DBF',
  /** A quiet second series: ink at reduced weight. */
  seriesSecondary: '#7F8CA1',
  danger: '#B3261E',
  warn: '#8A5300',
  safeBand: '#DDF4FA',
  /** The excursion hatch fill behind an out-of-range period. */
  excursionFill: '#B3261E',
  referenceBand: '#E9EEF5',
  ink: '#0F1B2D',
  text: '#0F1B2D',
  panel: '#FFFFFF',
};

/** Dark-theme equivalents, chosen for the same contrast, not inverted blindly. */
export const CHART_COLORS_DARK: ChartPalette = {
  grid: '#243552',
  axis: '#8392AA',
  series: '#3CC8E8',
  seriesSecondary: '#5E7191',
  danger: '#FF8B7E',
  warn: '#F0B94A',
  safeBand: '#10303B',
  excursionFill: '#FF8B7E',
  referenceBand: '#1A2A44',
  ink: '#E6ECF5',
  text: '#E6ECF5',
  panel: '#101B2E',
};

export const CHART_LABEL_STYLE = {
  fill: CHART_COLORS.axis,
  fontSize: 12,
  fontFamily: '"IBM Plex Sans", system-ui, sans-serif',
} as const;

/** The palette for the active theme. Charts read this, never the raw tokens. */
export function chartPalette(isDark: boolean): ChartPalette {
  return isDark ? CHART_COLORS_DARK : CHART_COLORS;
}

/**
 * Chart labels read in the same operating zone as every other calendar fact, so
 * an excursion hour on the trace matches the hour a record shows. See
 * `OPERATING_TIME_ZONE` in ./format.
 */
export function chartDateLabel(iso: string): string {
  const date = new Date(`${iso.slice(0, 10)}T00:00:00Z`);
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone: OPERATING_TIME_ZONE,
  }).format(date);
}

export function chartTimeLabel(iso: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: OPERATING_TIME_ZONE,
  }).format(new Date(iso));
}
