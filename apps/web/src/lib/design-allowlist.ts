/**
 * Token-defined gradients and shadow utilities allowed outside tokens.css.
 * Printed by design-system.test.ts when the allowlist changes.
 *
 * `linearGradient` and `url(#` are the inline SVG gradients inside a chart:
 * the ice area fill under the temperature trace. They are data-driven, not
 * decoration, and their stops come from chart-theme.ts.
 */

export const ALLOWED_GRADIENT_UTILITY_SUBSTRINGS = [
  'bg-page-gradient',
  'bg-sidebar-gradient',
  'bg-action-gradient',
  'bg-ice-fill',
  '<linearGradient',
  '</linearGradient',
  'url(#',
] as const;

export const ALLOWED_SHADOW_UTILITY_SUBSTRINGS = [
  'shadow-rest',
  'shadow-raised',
  'shadow-overlay',
] as const;
