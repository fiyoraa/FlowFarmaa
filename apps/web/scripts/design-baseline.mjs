#!/usr/bin/env node
/**
 * Regenerates apps/web/design-system-baseline.json.
 *
 * Run this at the end of a stage that removed legacy styling, so the ratchet
 * floor drops to the new (lower) counts. Counts may only fall: the enforcement
 * test fails if any file's count rises or a new offending file appears.
 *
 * Usage: npm run design:baseline --workspace=@flowfarmaa/web
 */

import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';

const WEB_ROOT = resolve(import.meta.dirname, '..');
const REPO_ROOT = resolve(WEB_ROOT, '..', '..');

const ROOTS = [join(WEB_ROOT, 'src'), join(REPO_ROOT, 'apps', 'api', 'prisma')];
const EXTRA = [join(WEB_ROOT, 'index.html')];
const EXTENSIONS = new Set(['.ts', '.tsx', '.css', '.html']);
const IGNORE_DIRS = new Set(['node_modules', 'dist', 'coverage', '__tests__']);
const IGNORE_FILES = new Set(['apps/web/src/test-setup.ts']);
const COLOUR_TOKEN_FILES = new Set([
  'apps/web/src/styles/tokens.css',
  'apps/web/src/lib/chart-theme.ts',
]);

const PATTERNS = {
  rawHex: /#[0-9A-Fa-f]{6}\b/g,
  roundedOffToken: /\brounded-(?:sm|md|lg|xl|2xl|3xl)\b/g,
  paletteFamilies:
    /\b(?:text|bg|border|outline|ring|fill|stroke|from|to|via|divide|placeholder|decoration|shadow|accent|caret)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3}\b/g,
};

function walk(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (IGNORE_DIRS.has(entry.name)) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

const repoPath = (file) =>
  file.replace(REPO_ROOT, '').replace(/\\/g, '/').replace(/^\//, '');

const files = ROOTS.flatMap((root) => walk(root))
  .concat(EXTRA)
  .filter((file) => EXTENSIONS.has(extname(file)) && !IGNORE_FILES.has(repoPath(file)));

const sortKeys = (object) =>
  Object.fromEntries(Object.entries(object).sort(([a], [b]) => a.localeCompare(b)));

function count(pattern, skip) {
  const counts = {};
  for (const file of files) {
    const relative = repoPath(file);
    if (skip?.(relative)) continue;
    const matches = readFileSync(file, 'utf8').match(new RegExp(pattern.source, pattern.flags));
    if (matches?.length) counts[relative] = matches.length;
  }
  return sortKeys(counts);
}

const baseline = {
  note: 'Stage A ratchet. Counts may only fall, and any new offending file fails the build. Stages B to D take every count to zero.',
  rawHex: count(PATTERNS.rawHex, (file) => COLOUR_TOKEN_FILES.has(file)),
  roundedOffToken: count(PATTERNS.roundedOffToken),
  paletteFamilies: count(PATTERNS.paletteFamilies),
};

writeFileSync(
  join(WEB_ROOT, 'design-system-baseline.json'),
  `${JSON.stringify(baseline, null, 2)}\n`,
);

const total = (object) => Object.values(object).reduce((sum, value) => sum + value, 0);
console.log('design-system-baseline.json written');
console.log(`  raw hex:        ${total(baseline.rawHex)} in ${Object.keys(baseline.rawHex).length} files`);
console.log(
  `  off-token radius: ${total(baseline.roundedOffToken)} in ${Object.keys(baseline.roundedOffToken).length} files`,
);
console.log(
  `  palette colours:  ${total(baseline.paletteFamilies)} in ${Object.keys(baseline.paletteFamilies).length} files`,
);
