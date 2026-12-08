/**
 * SLA maths, kept out of the component file so the component module only
 * exports components (which keeps React fast refresh working).
 */

export type SlaState = 'within' | 'near' | 'over';

export function slaStateFor(
  elapsedMinutes: number,
  targetMinutes: number,
  nearThresholdRatio = 0.8,
): SlaState {
  if (elapsedMinutes > targetMinutes) return 'over';
  if (elapsedMinutes >= targetMinutes * nearThresholdRatio) return 'near';
  return 'within';
}

/** The 3 px left border that marks a row, alongside the icon and the text. */
export function rowToneClassForSla(state: SlaState): string {
  if (state === 'over') return 'border-l-[3px] border-l-danger';
  if (state === 'near') return 'border-l-[3px] border-l-warn';
  return 'border-l-[3px] border-l-transparent';
}
