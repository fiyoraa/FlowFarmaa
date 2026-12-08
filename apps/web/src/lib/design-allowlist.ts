/**
 * Token-defined gradients and shadow utilities allowed outside tokens.css.
 * Printed by design-system.test.ts when the allowlist changes.
 */

export const ALLOWED_GRADIENT_UTILITY_SUBSTRINGS = [
  'bg-page-gradient',
  'bg-sidebar-gradient',
  'bg-action-gradient',
  'bg-ice-fill',
] as const;

export const ALLOWED_SHADOW_UTILITY_SUBSTRINGS = [
  'shadow-rest',
  'shadow-raised',
  'shadow-overlay',
] as const;
