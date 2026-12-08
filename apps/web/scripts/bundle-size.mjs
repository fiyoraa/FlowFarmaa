#!/usr/bin/env node
/**
 * Reports gzipped and raw sizes for the built JavaScript and CSS.
 *
 * Usage:
 *   npm run build --workspace=@flowfarmaa/web
 *   node apps/web/scripts/bundle-size.mjs
 */

import { readFileSync, readdirSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const WEB_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ASSETS = join(WEB_ROOT, 'dist', 'assets');

let jsRaw = 0;
let jsGz = 0;
let cssRaw = 0;
let cssGz = 0;

for (const file of readdirSync(ASSETS)) {
  const buffer = readFileSync(join(ASSETS, file));
  if (file.endsWith('.js')) {
    jsRaw += buffer.length;
    jsGz += gzipSync(buffer, { level: 9 }).length;
  }
  if (file.endsWith('.css')) {
    cssRaw += buffer.length;
    cssGz += gzipSync(buffer, { level: 9 }).length;
  }
}

const kb = (value) => (value / 1024).toFixed(1);
console.log(`JS:  ${kb(jsRaw)} kB raw, ${kb(jsGz)} kB gzipped`);
console.log(`CSS: ${kb(cssRaw)} kB raw, ${kb(cssGz)} kB gzipped`);
