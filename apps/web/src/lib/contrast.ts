/**
 * WCAG contrast maths and a parser for src/styles/tokens.css.
 *
 * Used only by the test suite: contrast.test.ts reads the real token file so the
 * documented figures in docs/design-system.md section 3 stay honest as tokens
 * change. Nothing here ships in the app bundle.
 */

export interface Rgb {
  r: number;
  g: number;
  b: number;
}

export interface TokenContrast {
  /** Relative luminance. */
  luminance: number;
}

export function parseHex(hex: string): Rgb {
  const clean = hex.trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) {
    throw new Error(`Expected a 6-digit hex colour, got "${hex}"`);
  }
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

function channelToLinear(value: number): number {
  const c = value / 255;
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

export function relativeLuminance(color: Rgb | string): number {
  const rgb = typeof color === 'string' ? parseHex(color) : color;
  return (
    0.2126 * channelToLinear(rgb.r) +
    0.7152 * channelToLinear(rgb.g) +
    0.0722 * channelToLinear(rgb.b)
  );
}

/** WCAG 2.x contrast ratio, rounded to two decimals. */
export function contrastRatio(a: Rgb | string, b: Rgb | string): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  const lighter = Math.max(la, lb);
  const darker = Math.min(la, lb);
  return Math.round(((lighter + 0.05) / (darker + 0.05)) * 100) / 100;
}

/**
 * Reads every `--token: #hex;` declaration out of the `:root` block and the
 * `[data-theme='dark']` block of a tokens.css file.
 */
export function parseTokenFile(css: string): { light: Record<string, string>; dark: Record<string, string> } {
  const light: Record<string, string> = {};
  const dark: Record<string, string> = {};

  const blockPattern = /(:root|\[data-theme='dark'\])\s*\{([\s\S]*?)\}/g;
  let block: RegExpExecArray | null;
  while ((block = blockPattern.exec(css)) !== null) {
    const [, selector, body] = block;
    const target = selector === ':root' ? light : dark;
    const declPattern = /--([a-z0-9-]+)\s*:\s*(#[0-9a-fA-F]{6})\s*;/g;
    let decl: RegExpExecArray | null;
    while ((decl = declPattern.exec(body)) !== null) {
      target[decl[1]] = decl[2].toLowerCase();
    }
  }

  return { light, dark };
}
