import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { contrastRatio, parseTokenFile } from '../lib/contrast';

// Read the token file the app actually ships. `import.meta.dirname` keeps this
// working whichever directory the test runner is invoked from.
const here = (import.meta as ImportMeta & { dirname: string }).dirname;
const { light, dark } = parseTokenFile(
  readFileSync(join(here, '..', 'styles', 'tokens.css'), 'utf8'),
);

type Theme = Record<string, string>;

/**
 * The documented figures in docs/design-system.md section 3. The test reads the
 * real tokens.css and asserts each pair still meets its WCAG floor, and that the
 * figure written in the docs is still true within rounding.
 */
const FIGURES: Array<{
  label: string;
  fg: string;
  bg: string;
  light: number;
  dark: number;
  /** 4.5 for body text, 3 for control outlines, 3 for large text. */
  minimum: number;
}> = [
  {
    label: 'text-primary on panel',
    fg: 'text-primary',
    bg: 'surface-panel',
    light: 17.79,
    dark: 14.43,
    minimum: 4.5,
  },
  {
    label: 'text-primary on page',
    fg: 'text-primary',
    bg: 'surface-page',
    light: 16.6,
    dark: 15.69,
    minimum: 4.5,
  },
  {
    label: 'text-primary on subtle',
    fg: 'text-primary',
    bg: 'surface-subtle',
    light: 15.6,
    dark: 13.18,
    minimum: 4.5,
  },
  {
    label: 'text-secondary on panel',
    fg: 'text-secondary',
    bg: 'surface-panel',
    light: 7.76,
    dark: 8.08,
    minimum: 4.5,
  },
  {
    label: 'text-secondary on page',
    fg: 'text-secondary',
    bg: 'surface-page',
    light: 7.24,
    dark: 8.78,
    minimum: 4.5,
  },
  {
    label: 'text-secondary on subtle',
    fg: 'text-secondary',
    bg: 'surface-subtle',
    light: 6.8,
    dark: 7.38,
    minimum: 4.5,
  },
  {
    label: 'text-tertiary on panel',
    fg: 'text-tertiary',
    bg: 'surface-panel',
    light: 5.22,
    dark: 5.42,
    minimum: 4.5,
  },
  {
    label: 'text-tertiary on page',
    fg: 'text-tertiary',
    bg: 'surface-page',
    light: 4.87,
    dark: 5.89,
    minimum: 4.5,
  },
  {
    label: 'text-tertiary on subtle',
    fg: 'text-tertiary',
    bg: 'surface-subtle',
    light: 4.57,
    dark: 4.95,
    minimum: 4.5,
  },
  {
    label: 'accent on panel',
    fg: 'accent',
    bg: 'surface-panel',
    light: 6.63,
    dark: 7.38,
    minimum: 4.5,
  },
  {
    label: 'accent on page',
    fg: 'accent',
    bg: 'surface-page',
    light: 6.18,
    dark: 8.02,
    minimum: 4.5,
  },
  {
    label: 'accent on subtle',
    fg: 'accent',
    bg: 'surface-subtle',
    light: 5.81,
    dark: 6.73,
    minimum: 4.5,
  },
  {
    label: 'accent-contrast on accent',
    fg: 'accent-contrast',
    bg: 'accent',
    light: 6.63,
    dark: 8.02,
    minimum: 4.5,
  },
  {
    label: 'accent-hover on panel',
    fg: 'accent-hover',
    bg: 'surface-panel',
    light: 8.27,
    dark: 9.42,
    minimum: 4.5,
  },
  {
    label: 'accent on accent-subtle',
    fg: 'accent',
    bg: 'accent-subtle',
    light: 5.71,
    dark: 6.34,
    minimum: 4.5,
  },
  {
    label: 'ok on panel',
    fg: 'ok',
    bg: 'surface-panel',
    light: 5.25,
    dark: 8.27,
    minimum: 4.5,
  },
  {
    label: 'ok on subtle',
    fg: 'ok',
    bg: 'surface-subtle',
    light: 4.6,
    dark: 7.55,
    minimum: 4.5,
  },
  {
    label: 'ok on ok-subtle',
    fg: 'ok',
    bg: 'ok-subtle',
    light: 4.63,
    dark: 6.85,
    minimum: 4.5,
  },
  {
    label: 'warn on panel',
    fg: 'warn',
    bg: 'surface-panel',
    light: 5.93,
    dark: 9.64,
    minimum: 4.5,
  },
  {
    label: 'warn on subtle',
    fg: 'warn',
    bg: 'surface-subtle',
    light: 5.19,
    dark: 8.8,
    minimum: 4.5,
  },
  {
    label: 'warn on warn-subtle',
    fg: 'warn',
    bg: 'warn-subtle',
    light: 5.37,
    dark: 8.4,
    minimum: 4.5,
  },
  {
    label: 'danger on panel',
    fg: 'danger',
    bg: 'surface-panel',
    light: 6.57,
    dark: 7.53,
    minimum: 4.5,
  },
  {
    label: 'danger on subtle',
    fg: 'danger',
    bg: 'surface-subtle',
    light: 5.76,
    dark: 6.88,
    minimum: 4.5,
  },
  {
    label: 'danger on danger-subtle',
    fg: 'danger',
    bg: 'danger-subtle',
    light: 5.75,
    dark: 7.07,
    minimum: 4.5,
  },
  {
    label: 'danger-contrast on danger',
    fg: 'danger-contrast',
    bg: 'danger',
    light: 6.57,
    dark: 8.19,
    minimum: 4.5,
  },
  {
    label: 'border-strong on panel (SC 1.4.11 non-text)',
    fg: 'border-strong',
    bg: 'surface-panel',
    light: 3.77,
    dark: 3.31,
    minimum: 3,
  },
  {
    label: 'border-strong on page (SC 1.4.11 non-text)',
    fg: 'border-strong',
    bg: 'surface-page',
    light: 3.52,
    dark: 3.6,
    minimum: 3,
  },
  {
    label: 'border-strong on subtle (SC 1.4.11 non-text)',
    fg: 'border-strong',
    bg: 'surface-subtle',
    light: 3.31,
    dark: 3.02,
    minimum: 3,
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

    // The documented figure stays true within rounding, so the docs cannot drift.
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
