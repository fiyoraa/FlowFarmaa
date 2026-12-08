#!/usr/bin/env node
/**
 * Text-only check that every utility class the source uses actually exists in
 * the built CSS.
 *
 * Tailwind silently drops a class it cannot resolve to a theme key. A typo such
 * as `border-border-strong` therefore compiles to nothing, the border vanishes,
 * and no test notices. This script closes that gap: it reads `dist/assets/*.css`,
 * extracts every class selector, and fails if a `bg-` / `text-` / `border-` /
 * `rounded-` / `shadow-` class used in `src` was never generated.
 *
 * Usage:
 *   npm run build --workspace=@flowfarmaa/web
 *   npm run check:classes --workspace=@flowfarmaa/web
 */

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

const WEB_ROOT = resolve(import.meta.dirname, '..');
const DIST_ASSETS = join(WEB_ROOT, 'dist', 'assets');
const SRC = join(WEB_ROOT, 'src');

function scroll(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) {
      if (name === '__tests__') continue;
      scroll(full, out);
    } else if (/\.(tsx?|html)$/.test(name)) {
      out.push(full);
    }
  }
  return out;
}

function classSelectors(css) {
  const found = new Set();
  const pattern = /\.((?:\\[^\s{},:>+~()\\]|[^\s{},:>+~()\\])+)/g;
  for (const match of css.matchAll(pattern)) {
    found.add(match[1].replace(/\\/g, ''));
  }
  return found;
}

/** Classes written in source, limited to the families this check owns. */
function sourceClasses(files) {
  const found = new Set();
  // A class is a family prefix plus segments: `border-l-[3px]`, `bg-ok-subtle`.
  // Each segment is a name or a bracket value, so arbitrary values stay intact.
  const token =
    /(?:^|[\s"'`{])((?:[a-z]+:)*(?:bg|text|border|outline|rounded|shadow)(?:-(?:\[[^\]]+\]|[a-z0-9][a-z0-9./%]*))*)/g;
  for (const file of files) {
    const text = readFileSync(file, 'utf8');
    for (const match of text.matchAll(token)) {
      found.add(match[1]);
    }
  }
  return found;
}

const cssFile = readdirSync(DIST_ASSETS).find((name) => name.endsWith('.css'));
if (!cssFile) {
  console.error('No built CSS found. Run `npm run build` first.');
  process.exit(1);
}

const available = classSelectors(readFileSync(join(DIST_ASSETS, cssFile), 'utf8'));
const used = sourceClasses(scroll(SRC));

const missing = [...used]
  .filter((name) => !name.includes('[') || true)
  .filter((name) => {
    if (available.has(name)) return false;
    // Dynamic fragments such as `border-l-` built from a template are not real.
    return true;
  })
  .filter((name) => /^(bg|text|border|outline|rounded|shadow)-/.test(name))
  .sort();

if (missing.length > 0) {
  console.error(`${missing.length} class(es) are used but never generated:`);
  for (const name of missing) console.error(`  ${name}`);
  console.error('\nA class listed here resolves to nothing at runtime.');
  process.exitCode = 1;
} else {
  console.log(`All ${used.size} utility classes used in src exist in the built CSS.`);
}
