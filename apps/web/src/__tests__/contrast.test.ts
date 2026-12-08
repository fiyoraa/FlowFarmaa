import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { contrastRatio, parseTokenFile } from '../lib/contrast';

const here = (import.meta as ImportMeta & { dirname: string }).dirname;
const { light, dark } = parseTokenFile(
  readFileSync(join(here, '..', 'styles', 'tokens.css'), 'utf8'),
);

type Theme = Record<string, string>;

const FIGURES: Array<{
  label: string;
  fg: string;
  bg: string;
  light: number;
  dark: number;
  minimum: number;
}> = [
  {
    label: 'text-primary on panel',
    fg: 'text-primary',
    bg: 'surface-panel',
    light: 17.28,
    dark: 14.51,
    minimum: 4.5,
  },
  {
    label: 'text-primary on page',
    fg: 'text-primary',
    bg: 'surface-page',
    light: 15.81,
    dark: 15.78,
    minimum: 4.5,
  },
  {
    label: 'text-primary on subtle',
    fg: 'text-primary',
    bg: 'surface-subtle',
    light: 14.83,
    dark: 12.12,
    minimum: 4.5,
  },
  {
    label: 'text-secondary on panel',
    fg: 'text-secondary',
    bg: 'surface-panel',
    light: 7.76,
    dark: 8.41,
    minimum: 4.5,
  },
  {
    label: 'text-secondary on page',
    fg: 'text-secondary',
    bg: 'surface-page',
    light: 7.1,
    dark: 9.14,
    minimum: 4.5,
  },
  {
    label: 'text-secondary on subtle',
    fg: 'text-secondary',
    bg: 'surface-subtle',
    light: 6.66,
    dark: 7.02,
    minimum: 4.5,
  },
  {
    label: 'text-tertiary on panel',
    fg: 'text-tertiary',
    bg: 'surface-panel',
    light: 5.64,
    dark: 5.46,
    minimum: 4.5,
  },
  {
    label: 'text-tertiary on page',
    fg: 'text-tertiary',
    bg: 'surface-page',
    light: 5.15,
    dark: 5.94,
    minimum: 4.5,
  },
  {
    label: 'text-tertiary on subtle',
    fg: 'text-tertiary',
    bg: 'surface-subtle',
    light: 4.83,
    dark: 4.56,
    minimum: 4.5,
  },
  {
    label: 'action on panel',
    fg: 'action',
    bg: 'surface-panel',
    light: 6.27,
    dark: 6.99,
    minimum: 4.5,
  },
  {
    label: 'action on page',
    fg: 'action',
    bg: 'surface-page',
    light: 5.74,
    dark: 7.6,
    minimum: 4.5,
  },
  {
    label: 'action on subtle',
    fg: 'action',
    bg: 'surface-subtle',
    light: 5.38,
    dark: 5.84,
    minimum: 4.5,
  },
  {
    label: 'action-contrast on action',
    fg: 'action-contrast',
    bg: 'action',
    light: 6.27,
    dark: 7.89,
    minimum: 4.5,
  },
  {
    label: 'action-hover on panel',
    fg: 'action-hover',
    bg: 'surface-panel',
    light: 8.05,
    dark: 9.42,
    minimum: 4.5,
  },
  {
    label: 'action on action-subtle',
    fg: 'action',
    bg: 'action-subtle',
    light: 5.35,
    dark: 6.06,
    minimum: 4.5,
  },
  {
    label: 'ok on panel',
    fg: 'ok',
    bg: 'surface-panel',
    light: 5.35,
    dark: 8.43,
    minimum: 4.5,
  },
  {
    label: 'ok on subtle',
    fg: 'ok',
    bg: 'surface-subtle',
    light: 4.59,
    dark: 7.04,
    minimum: 4.5,
  },
  {
    label: 'ok on ok-subtle',
    fg: 'ok',
    bg: 'ok-subtle',
    light: 4.72,
    dark: 7.24,
    minimum: 4.5,
  },
  {
    label: 'warn on panel',
    fg: 'warn',
    bg: 'surface-panel',
    light: 6.33,
    dark: 9.64,
    minimum: 4.5,
  },
  {
    label: 'warn on subtle',
    fg: 'warn',
    bg: 'surface-subtle',
    light: 5.43,
    dark: 8.05,
    minimum: 4.5,
  },
  {
    label: 'warn on warn-subtle',
    fg: 'warn',
    bg: 'warn-subtle',
    light: 5.65,
    dark: 7.97,
    minimum: 4.5,
  },
  {
    label: 'danger on panel',
    fg: 'danger',
    bg: 'surface-panel',
    light: 6.54,
    dark: 7.59,
    minimum: 4.5,
  },
  {
    label: 'danger on subtle',
    fg: 'danger',
    bg: 'surface-subtle',
    light: 5.61,
    dark: 6.34,
    minimum: 4.5,
  },
  {
    label: 'danger on danger-subtle',
    fg: 'danger',
    bg: 'danger-subtle',
    light: 5.6,
    dark: 7.14,
    minimum: 4.5,
  },
  {
    label: 'danger-contrast on danger',
    fg: 'danger-contrast',
    bg: 'danger',
    light: 6.54,
    dark: 8.56,
    minimum: 4.5,
  },
  {
    label: 'border-strong on panel (SC 1.4.11 non-text)',
    fg: 'border-strong',
    bg: 'surface-panel',
    light: 4.02,
    dark: 4.13,
    minimum: 3,
  },
  {
    label: 'border-strong on page (SC 1.4.11 non-text)',
    fg: 'border-strong',
    bg: 'surface-page',
    light: 3.68,
    dark: 4.49,
    minimum: 3,
  },
  {
    label: 'border-strong on subtle (SC 1.4.11 non-text)',
    fg: 'border-strong',
    bg: 'surface-subtle',
    light: 3.45,
    dark: 3.45,
    minimum: 3,
  },
  {
    label: 'text-tertiary on action-subtle (selected queue row)',
    fg: 'text-tertiary',
    bg: 'action-subtle',
    light: 4.8,
    dark: 4.74,
    minimum: 4.5,
  },
  {
    label: 'ice on panel (SC 1.4.11 non-text)',
    fg: 'ice',
    bg: 'surface-panel',
    light: 3.74,
    dark: 8.72,
    minimum: 3,
  },
  {
    label: 'ice on page (SC 1.4.11 non-text)',
    fg: 'ice',
    bg: 'surface-page',
    light: 3.42,
    dark: 9.48,
    minimum: 3,
  },
  {
    label: 'ink-text on ink (sidebar)',
    fg: 'ink-text',
    bg: 'ink',
    light: 14.71,
    dark: 16.37,
    minimum: 4.5,
  },
  {
    label: 'ink-muted on ink (sidebar)',
    fg: 'ink-muted',
    bg: 'ink',
    light: 8.55,
    dark: 7.61,
    minimum: 4.5,
  },
];

function resolve(theme: Theme, token: string): string {
  const value = theme[token];
  if (!value) {
    throw new Error(`Token --${token} is missing from tokens.css`);
  }
  return value;
}

describe('design token contrast', () => {
  it.each(FIGURES)('$label meets WCAG in both themes', (figure) => {
    const lightRatio = contrastRatio(resolve(light, figure.fg), resolve(light, figure.bg));
    const darkRatio = contrastRatio(resolve(dark, figure.fg), resolve(dark, figure.bg));

    expect(
      lightRatio,
      `light ${figure.fg} on ${figure.bg} is ${lightRatio}:1, needs ${figure.minimum}:1`,
    ).toBeGreaterThanOrEqual(figure.minimum);

    expect(
      darkRatio,
      `dark ${figure.fg} on ${figure.bg} is ${darkRatio}:1, needs ${figure.minimum}:1`,
    ).toBeGreaterThanOrEqual(figure.minimum);

    expect(lightRatio).toBeCloseTo(figure.light, 1);
    expect(darkRatio).toBeCloseTo(figure.dark, 1);
  });

  it('defines every token in both themes', () => {
    const lightKeys = Object.keys(light).sort();
    const darkKeys = Object.keys(dark).sort();
    expect(darkKeys).toEqual(lightKeys);
    expect(lightKeys.length).toBeGreaterThan(15);
  });
});
