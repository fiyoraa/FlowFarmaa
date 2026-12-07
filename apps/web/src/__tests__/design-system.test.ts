import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type {
  BatchStatus,
  LedgerMovementType,
  PickupBookingStatus,
  PrescriptionStatus,
} from '../api/types';
import {
  ALLERGY_SEVERITY,
  BATCH_STATUS,
  INTERACTION_SEVERITY,
  LEDGER_MOVEMENT,
  PICKUP_BOOKING_STATUS,
  PRESCRIPTION_STAGES,
  PRESCRIPTION_STATUS,
  plural,
  pluralOrNone,
} from '../lib/labels';
import { ROUTE_TITLES } from '../lib/page-titles';

/*
 * The design rules that a machine can check, run against the real source tree.
 *
 * Scope is apps/web/src, apps/web/index.html and the API seed files. Test files
 * are excluded from the copy and colour scans: they hold regex literals and
 * fixture strings, not user-facing copy.
 *
 * Three tiers:
 *   1. Hard failure, no allowlist: dashes, case, decoration, banned copy.
 *   2. Ratchet: the legacy counts in design-system-baseline.json may only fall.
 *   3. Scope: a literal colour may only live in tokens.css or chart-theme.ts.
 */

const here = (import.meta as ImportMeta & { dirname: string }).dirname;
const WEB_ROOT = join(here, '..', '..');
const REPO_ROOT = join(WEB_ROOT, '..', '..');

const SCAN_ROOTS = [join(WEB_ROOT, 'src'), join(REPO_ROOT, 'apps', 'api', 'prisma')];
const EXTRA_FILES = [join(WEB_ROOT, 'index.html')];
const EXTENSIONS = new Set(['.ts', '.tsx', '.css', '.html']);
const IGNORE_DIRS = new Set(['node_modules', 'dist', 'coverage', '__tests__']);
const IGNORE_FILES = new Set(['apps/web/src/test-setup.ts']);

const COLOUR_TOKEN_FILES = new Set([
  'apps/web/src/styles/tokens.css',
  'apps/web/src/lib/chart-theme.ts',
]);

const BASELINE = JSON.parse(
  readFileSync(join(WEB_ROOT, 'design-system-baseline.json'), 'utf8'),
) as {
  rawHex: Record<string, number>;
  roundedOffToken: Record<string, number>;
  paletteFamilies: Record<string, number>;
};

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (IGNORE_DIRS.has(entry.name)) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

function repoPath(file: string): string {
  return file.replace(REPO_ROOT, '').replace(/\\/g, '/').replace(/^\//, '');
}

function extOf(file: string): string {
  const dot = file.lastIndexOf('.');
  return dot === -1 ? '' : file.slice(dot);
}

const FILES = SCAN_ROOTS.flatMap((root) => walk(root))
  .concat(EXTRA_FILES)
  .filter((file) => EXTENSIONS.has(extOf(file)) && !IGNORE_FILES.has(repoPath(file)))
  .sort();

/**
 * Seed files are data. Operator-facing console output in the seeder is not copy
 * a patient or pharmacist ever reads, so the copy scans skip any file named
 * seed*. Everything else in prisma is still scanned.
 */
const COPY_FILES = FILES.filter((file) => !/(^|\/)seed[^/]*\.ts$/.test(repoPath(file)));

const PALETTE_FAMILIES =
  /\b(?:text|bg|border|outline|ring|fill|stroke|from|to|via|divide|placeholder|decoration|shadow|accent|caret)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3}\b/g;
const HEX = /#[0-9A-Fa-f]{6}\b/g;
const OFF_TOKEN_RADIUS = /\brounded-(?:sm|md|lg|xl|2xl|3xl)\b/g;
const IN_APP_SCOPE = (file: string) => file.startsWith('apps/web/');

function globalMatches(text: string, pattern: RegExp): number {
  return text.match(new RegExp(pattern.source, pattern.flags))?.length ?? 0;
}

function countByFile(pattern: RegExp, keep: (file: string) => boolean = () => true): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const file of FILES) {
    const relative = repoPath(file);
    if (!keep(relative)) continue;
    const count = globalMatches(readFileSync(file, 'utf8'), pattern);
    if (count > 0) counts[relative] = count;
  }
  return counts;
}

interface Hit {
  file: string;
  line: number;
  text: string;
}

function hits(pattern: RegExp, files: string[] = COPY_FILES): Hit[] {
  const found: Hit[] = [];
  for (const file of files) {
    readFileSync(file, 'utf8')
      .split(/\r?\n/)
      .forEach((text, index) => {
        if (new RegExp(pattern.source, pattern.flags.replace('g', '')).test(text)) {
          found.push({ file: repoPath(file), line: index + 1, text: text.trim() });
        }
      });
  }
  return found;
}

function describeHits(list: Hit[]): string {
  return list.map((hit) => `${hit.file}:${hit.line}  ${hit.text}`).join('\n');
}

/* ------------------------------------------------------------------ */
/* 1. Hard failure. No allowlist.                                      */
/* ------------------------------------------------------------------ */

describe('copy and decoration rules', () => {
  it('has no em dash or en dash', () => {
    const found = hits(/[–—]/);
    expect(found, `Remove these:\n${describeHits(found)}`).toHaveLength(0);
  });

  it('has no all-caps labels', () => {
    const found = hits(/\buppercase\b/);
    expect(found, `Use sentence case:\n${describeHits(found)}`).toHaveLength(0);
  });

  it('has no letter-spacing used as a style layer', () => {
    const found = hits(/\btracking-/);
    expect(found, `Remove tracking-:\n${describeHits(found)}`).toHaveLength(0);
  });

  it('has no gradients', () => {
    const found = hits(/gradient/);
    expect(found, `Flat surfaces only:\n${describeHits(found)}`).toHaveLength(0);
  });

  it('has no emoji', () => {
    const found = hits(/[\u{1F300}-\u{1FAFF}]/u);
    expect(found, `Icons only, never emoji:\n${describeHits(found)}`).toHaveLength(0);
  });

  it('has no middle-dot separator', () => {
    const found = hits(/·/);
    expect(found, `Rewrite the sentence:\n${describeHits(found)}`).toHaveLength(0);
  });

  it('has no arrow glyphs in copy', () => {
    const found = hits(/[→←➜»]/u);
    expect(found, `Buttons name the action in words:\n${describeHits(found)}`).toHaveLength(0);
  });

  it('has no hedged "(s)" plurals', () => {
    // Matches "incident(s)" but not an arrow function parameter written "(s)".
    const found = hits(/[A-Za-z]\(\s*s\s*\)/);
    expect(found, `Use the plural helper:\n${describeHits(found)}`).toHaveLength(0);
  });

  it('does not count "SKUs" at people', () => {
    const found = hits(/\bSKUs\b/);
    expect(found, `Say "drugs":\n${describeHits(found)}`).toHaveLength(0);
  });

  it('has no ampersand used as a conjunction in copy', () => {
    // JSX text ("Drug & batch") and string literals ('Register & sign in').
    // `&&` and `&amp;` never match because the "and" looks for a word after.
    const found = hits(
      />[^<>{}]*\b[A-Za-z]+\s&\s[A-Za-z]|\b[A-Z][a-z]+\s&\s[a-z]|\b[a-z]+\s&\s[A-Z]|\b[a-z]+\s&\s[a-z]+/,
    );
    expect(found, `Write "and":\n${describeHits(found)}`).toHaveLength(0);
  });

  it('has no developer language in user-facing copy', () => {
    const found = hits(/\b(MongoDB|aggregation pipeline|client-side|GitHub Pages preview)\b/);
    expect(
      found,
      `Describe the user's situation, not the stack:\n${describeHits(found)}`,
    ).toHaveLength(0);
  });
});

/* ------------------------------------------------------------------ */
/* 3. Literal colour scope.                                            */
/* ------------------------------------------------------------------ */

describe('literal colours', () => {
  it('live only in tokens.css and chart-theme.ts', () => {
    const outside = Object.keys(countByFile(HEX, IN_APP_SCOPE)).filter(
      (file) => !COLOUR_TOKEN_FILES.has(file),
    );
    // Landing all of these is stages B to D. Until then the ratchet below holds
    // the line and fails if the set grows or any count rises.
    expect(outside).toEqual(Object.keys(BASELINE.rawHex));
  });

  it('are gone from the app entry and shell', () => {
    const counts = countByFile(HEX, IN_APP_SCOPE);
    for (const file of [
      'apps/web/src/App.tsx',
      'apps/web/src/main.tsx',
      'apps/web/src/components/layout/AppShell.tsx',
      'apps/web/src/components/ui',
    ]) {
      const hits = Object.keys(counts).filter((key) => key.startsWith(file));
      expect(hits, `${file} must read tokens only`).toHaveLength(0);
    }
  });
});

/* ------------------------------------------------------------------ */
/* 2. Ratchet against design-system-baseline.json                      */
/* ------------------------------------------------------------------ */

function ratchet(
  label: string,
  pattern: RegExp,
  baseline: Record<string, number>,
  excludeFromCheck: (file: string) => boolean = () => false,
): void {
  const current = Object.fromEntries(
    Object.entries(countByFile(pattern)).filter(([file]) => !excludeFromCheck(file)),
  );
  const problems: string[] = [];

  for (const [file, count] of Object.entries(current)) {
    const allowed = baseline[file];
    if (allowed === undefined) {
      problems.push(`${file} is new with ${count} hits and has no baseline entry`);
    } else if (count > allowed) {
      problems.push(`${file} went from ${allowed} to ${count}`);
    }
  }

  // Improvement is reported, not failed: regenerating the baseline is a chore,
  // and a stricter floor is still enforced by the growth check above. Run
  // `npm run design:baseline --workspace=@flowfarmaa/web` after a stage lands.
  const improved = Object.entries(baseline).filter(
    ([file, allowed]) => (current[file] ?? 0) < allowed,
  );
  if (improved.length > 0) {
    console.info(
      `${label}: ${improved.length} file(s) improved. Regenerate the baseline: ` +
        improved.map(([file]) => file).join(', '),
    );
  }

  if (problems.length > 0) {
    throw new Error(`${label}:\n${problems.join('\n')}`);
  }
}

describe('legacy design drift may only shrink', () => {
  it('does not add raw hex outside the two colour files', () => {
    ratchet('raw hex grew', HEX, BASELINE.rawHex, (file) => COLOUR_TOKEN_FILES.has(file));
  });

  it('does not add rounded-sm/md/lg/xl/2xl/3xl', () => {
    ratchet('off-token radius grew', OFF_TOKEN_RADIUS, BASELINE.roundedOffToken);
  });

  it('does not add Tailwind palette colour utilities', () => {
    ratchet('palette colour grew', PALETTE_FAMILIES, BASELINE.paletteFamilies);
  });
});

/* ------------------------------------------------------------------ */
/* Structured checks                                                   */
/* ------------------------------------------------------------------ */

describe('fonts and page titles', () => {
  it('does not load fonts from a third party', () => {
    const html = readFileSync(join(WEB_ROOT, 'index.html'), 'utf8');
    expect(html).not.toMatch(/fonts\.googleapis\.com|fonts\.gstatic\.com/);
    expect(html).not.toMatch(/@import\s+url\(/);
  });

  it('has a document title for every route that renders a page', () => {
    const app = readFileSync(join(WEB_ROOT, 'src', 'App.tsx'), 'utf8');
    const blocks = app.split('<Route').slice(1);
    const routes = blocks
      // Redirect-only routes never render, so they carry no page title.
      .filter((block) => !block.includes('<Navigate'))
      .map((block) => /path="([^"]+)"/.exec(block)?.[1])
      .filter((route): route is string => Boolean(route) && route !== '*');

    const known = new Set(ROUTE_TITLES.map((rule) => rule.pattern));
    const missing = routes.filter((route) => !known.has(route));
    expect(missing, `Add a title for: ${missing.join(', ')}`).toHaveLength(0);
  });

  it('uses sentence case and no dashes in page titles', () => {
    for (const rule of ROUTE_TITLES) {
      expect(rule.title).not.toMatch(/[–—·]/);
      expect(rule.title).not.toMatch(/^[A-Z\s]+$/);
    }
  });
});

describe('label map', () => {
  it('covers every prescription status', () => {
    const statuses: PrescriptionStatus[] = [
      'SUBMITTED',
      'VERIFIED',
      'PREPARING',
      'READY',
      'DISPENSED',
      'NEEDS_ATTENTION',
      'REJECTED',
      'CANCELLED',
      'EXPIRED',
    ];
    for (const status of statuses) {
      expect(PRESCRIPTION_STATUS[status]?.label).toBeTruthy();
    }
  });

  it('covers every batch, booking and ledger enum', () => {
    for (const status of ['AVAILABLE', 'QUARANTINED', 'EXPIRED', 'DEPLETED'] as BatchStatus[]) {
      expect(BATCH_STATUS[status]?.label).toBeTruthy();
    }
    for (const status of [
      'CONFIRMED',
      'CHECKED_IN',
      'COMPLETED',
      'CANCELLED',
      'NO_SHOW',
    ] as PickupBookingStatus[]) {
      expect(PICKUP_BOOKING_STATUS[status]?.label).toBeTruthy();
    }
    for (const move of [
      'RECEIVE',
      'RESERVE',
      'RELEASE',
      'DISPENSE',
      'ADJUST',
      'DISCARD',
    ] as LedgerMovementType[]) {
      expect(LEDGER_MOVEMENT[move]?.label).toBeTruthy();
    }
    for (const severity of ['MILD', 'MODERATE', 'SEVERE'] as const) {
      expect(ALLERGY_SEVERITY[severity]?.label).toBeTruthy();
    }
    for (const severity of ['MINOR', 'MODERATE', 'MAJOR'] as const) {
      expect(INTERACTION_SEVERITY[severity]?.label).toBeTruthy();
    }
  });

  it('keeps one badge family per concept', () => {
    expect(PRESCRIPTION_STATUS.READY.family).toBe('ok');
    expect(PRESCRIPTION_STATUS.NEEDS_ATTENTION.family).toBe('danger');
    expect(PRESCRIPTION_STATUS.REJECTED.family).toBe('danger');
    expect(BATCH_STATUS.AVAILABLE.family).toBe('ok');
    expect(BATCH_STATUS.QUARANTINED.family).toBe('danger');
    expect(PICKUP_BOOKING_STATUS.NO_SHOW.family).toBe('warn');
  });

  it('orders the stage headers the way the workflow runs', () => {
    expect(PRESCRIPTION_STAGES).toEqual(['SUBMITTED', 'VERIFIED', 'PREPARING', 'READY']);
  });

  it('pluralises counts without hedging', () => {
    expect(plural(0, 'excursion')).toBe('0 excursions');
    expect(plural(1, 'drug')).toBe('1 drug');
    expect(plural(2, 'drug')).toBe('2 drugs');
    expect(pluralOrNone(0, 'excursion')).toBe('No excursions');
    expect(pluralOrNone(1, 'excursion')).toBe('1 excursion');
  });
});
