import axe from 'axe-core';
import { describe, expect, it } from 'vitest';

/**
 * A minimal axe run over rendered markup in jsdom.
 *
 * jsdom cannot compute layout, so rules that need real geometry are switched
 * off: colour-contrast is covered by contrast.test.ts against the token file,
 * and the region and landmark rules depend on a full page shell. Everything
 * here is about semantics: accessible names, roles, label association, heading
 * order, and ARIA validity.
 */

const DISABLED_RULES = {
  'color-contrast': { enabled: false },
  region: { enabled: false },
  'landmark-one-main': { enabled: false },
  'page-has-heading-one': { enabled: false },
};

const AXE_OPTIONS: axe.RunOptions = {
  runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'] },
  rules: DISABLED_RULES,
};

export async function expectNoA11yViolations(container: HTMLElement, context: string) {
  const results = await axe.run(container, AXE_OPTIONS);

  const problems = results.violations.map((violation) => {
    const targets = violation.nodes
      .map((node) => node.target.join(' '))
      .slice(0, 4)
      .join(' | ');
    return `${violation.id} (${violation.impact}): ${violation.help}\n    ${targets}`;
  });

  expect(
    results.violations,
    `${context} has ${results.violations.length} accessibility issue(s):\n${problems.join('\n')}`,
  ).toHaveLength(0);
}

describe('axe runs in this environment', () => {
  it('is set up correctly', () => {
    expect(typeof axe.run).toBe('function');
  });
});
