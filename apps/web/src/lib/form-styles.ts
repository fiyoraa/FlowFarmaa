/** Shared control styling so form controls and FormField stay in step. */

export const CONTROL_BASE =
  'w-full rounded-control border bg-surface-panel px-3 text-body text-primary placeholder:text-tertiary ' +
  'transition-colors duration-150 ease-out disabled:cursor-not-allowed disabled:bg-surface-subtle';

export const CONTROL_STATE = {
  rest: 'border-border-strong outline-border-strong hover:border-border-strong',
  invalid: 'border-danger outline-border-strong',
} as const;

export function controlClasses(invalid = false): string {
  return [CONTROL_BASE, 'h-9', invalid ? CONTROL_STATE.invalid : CONTROL_STATE.rest].join(' ');
}
