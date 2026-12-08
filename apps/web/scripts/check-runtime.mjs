#!/usr/bin/env node
/**
 * Text-only runtime audit of the built app.
 *
 * Drives system Chrome or Edge through the DevTools Protocol with Node's
 * built-in WebSocket (no extra dependency, no screenshots) and checks, per
 * route:
 *
 *   - no console errors and no failed network requests
 *   - the browser tab title matches the route title map
 *   - exactly one h1, and it matches the page name
 *   - the semantic tokens actually resolve (body background and text colour
 *     equal the token values for the active theme)
 *   - the font in use is IBM Plex Sans, not a fallback
 *
 * Usage:
 *   npm run check:runtime --workspace=@flowfarmaa/web
 *   npm run check:runtime --workspace=@flowfarmaa/web -- --serve=dev
 */

import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { extname, join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const WEB_ROOT = resolve(import.meta.dirname, '..');
const DIST = join(WEB_ROOT, 'dist');

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter(Boolean);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
};

const DEPOT_A = '00000000-0000-4000-8001-000000000001';

const SESSIONS = {
  pharmacist: {
    id: '00000000-0000-4000-8002-000000000002',
    email: 'pharmacist1.depota@flowfarmaa.test',
    fullName: 'Maya Putri',
    role: 'PHARMACIST',
    pharmacyId: DEPOT_A,
    patientId: null,
    medicalRecordNumber: null,
    licenseNumber: 'SIPA-FICT-002',
  },
  admin: {
    id: '00000000-0000-4000-8002-000000000006',
    email: 'admin.depota@flowfarmaa.test',
    fullName: 'Rina Kusuma',
    role: 'PHARMACY_ADMIN',
    pharmacyId: DEPOT_A,
    patientId: null,
    medicalRecordNumber: null,
    licenseNumber: 'SIPA-FICT-006',
  },
  patient: {
    id: '00000000-0000-4000-8002-000000000004',
    email: 'patient.budi@flowfarmaa.test',
    fullName: 'Budi Santoso',
    role: 'PATIENT',
    pharmacyId: null,
    patientId: '00000000-0000-4000-8003-000000000001',
    medicalRecordNumber: 'MRN-2026-0001',
    licenseNumber: null,
  },
  doctor: {
    id: '00000000-0000-4000-8002-000000000001',
    email: 'doctor.andi@flowfarmaa.test',
    fullName: 'Dr. Andi Pratama',
    role: 'DOCTOR',
    pharmacyId: null,
    patientId: null,
    medicalRecordNumber: null,
    licenseNumber: 'SIPA-FICT-001',
  },
};

/** Page name and tab title from docs/design-system.md section 8. */
const ROUTES = [
  { path: '/login', page: 'Sign in', session: null },
  { path: '/register', page: 'Register', session: null },
  { path: '/pharmacist', page: 'Prescription queue', session: 'pharmacist' },
  { path: '/pharmacist/pickups', page: 'Counter pickups', session: 'pharmacist' },
  { path: '/admin/dashboard', page: 'Analytics', session: 'admin' },
  { path: '/admin/cold-chain', page: 'Cold chain', session: 'admin' },
  { path: '/admin/batches', page: 'Inventory', session: 'admin' },
  { path: '/admin/ledger', page: 'Stock ledger', session: 'admin' },
  { path: '/admin/pickup', page: 'Counters and slots', session: 'admin' },
  { path: '/admin/drugs', page: 'Drug formulary', session: 'admin' },
  { path: '/patient', page: 'My prescriptions', session: 'patient' },
  { path: '/doctor', page: 'My prescriptions', session: 'doctor' },
  { path: '/doctor/new', page: 'New prescription', session: 'doctor' },
  { path: '/notifications', page: 'Notifications', session: 'pharmacist' },
];

// rgb values of the page-surface and text-primary tokens in src/styles/tokens.css.
const LIGHT = { page: 'rgb(242, 245, 249)', text: 'rgb(15, 27, 45)' };
const DARK = { page: 'rgb(10, 18, 32)', text: 'rgb(230, 236, 245)' };

function parseArgs(argv) {
  const args = { width: 1440, height: 900 };
  for (const arg of argv) {
    if (arg.startsWith('--width=')) args.width = Number(arg.split('=')[1]);
    if (arg.startsWith('--height=')) args.height = Number(arg.split('=')[1]);
  }
  return args;
}

function startStaticServer() {
  const server = createServer(async (req, res) => {
    const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
    let filePath = join(DIST, urlPath === '/' ? 'index.html' : urlPath);
    if (!existsSync(filePath) || urlPath.endsWith('/') || !extname(filePath)) {
      filePath = join(DIST, 'index.html');
    }
    try {
      const body = await readFile(filePath);
      res.writeHead(200, { 'Content-Type': MIME[extname(filePath)] ?? 'application/octet-stream' });
      res.end(body);
    } catch {
      res.writeHead(404);
      res.end('not found');
    }
  });
  return new Promise((done) => server.listen(0, '127.0.0.1', () => done(server)));
}

class Cdp {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
    this.sessionId = null;
  }

  async connect() {
    await new Promise((done, reject) => {
      this.ws.addEventListener('open', done, { once: true });
      this.ws.addEventListener('error', reject, { once: true });
    });
    this.ws.addEventListener('message', (event) => {
      const message = JSON.parse(event.data);
      if (message.id && this.pending.has(message.id)) {
        const { resolve: finish, reject } = this.pending.get(message.id);
        this.pending.delete(message.id);
        if (message.error) reject(new Error(message.error.message));
        else finish(message.result);
        return;
      }
      for (const fn of this.listeners.get(message.method) ?? []) fn(message.params);
    });
  }

  send(method, params = {}) {
    const id = this.nextId++;
    const payload = { id, method, params };
    if (this.sessionId) payload.sessionId = this.sessionId;
    this.ws.send(JSON.stringify(payload));
    return new Promise((resolveMessage, reject) =>
      this.pending.set(id, { resolve: resolveMessage, reject }),
    );
  }

  on(method, fn) {
    const set = this.listeners.get(method) ?? new Set();
    set.add(fn);
    this.listeners.set(method, set);
  }

  once(method) {
    return new Promise((done) => {
      const fn = (params) => {
        this.listeners.get(method)?.delete(fn);
        done(params);
      };
      this.on(method, fn);
    });
  }

  close() {
    this.ws.close();
  }
}

async function evaluate(cdp, expression) {
  const { result, exceptionDetails } = await cdp.send('Runtime.evaluate', {
    expression,
    returnByValue: true,
    awaitPromise: true,
  });
  if (exceptionDetails) throw new Error(exceptionDetails.text ?? 'Evaluation failed');
  return result.value;
}

async function navigate(cdp, url) {
  const loaded = cdp.once('Page.loadEventFired');
  await cdp.send('Page.navigate', { url });
  await loaded;
  await sleep(300);
}

const PROBE = `(() => {
  const body = getComputedStyle(document.body);
  const h1 = document.querySelector('h1');
  return {
    title: document.title,
    h1Count: document.querySelectorAll('h1').length,
    h1: h1 ? h1.textContent.trim() : null,
    bodyBg: body.backgroundColor,
    bodyColor: body.color,
    font: body.fontFamily.split(',')[0].replace(/"/g, '').trim(),
    theme: document.documentElement.getAttribute('data-theme'),
    landing: location.pathname,
    fontLoaded: document.fonts ? [...document.fonts].some((f) => f.family.includes('IBM Plex Sans') && f.status === 'loaded') : null,
  };
})()`;

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const chromePath = CHROME_CANDIDATES.find((candidate) => existsSync(candidate));
  if (!chromePath) {
    console.error('No Chrome or Edge found. Set CHROME_PATH, or skip this check.');
    process.exit(2);
  }
  if (!existsSync(join(DIST, 'index.html'))) {
    console.error('apps/web/dist is missing. Run npm run build --workspace=@flowfarmaa/web first.');
    process.exit(2);
  }

  const server = await startStaticServer();
  const base = `http://127.0.0.1:${server.address().port}`;

  const chrome = spawn(
    chromePath,
    [
      '--headless=new',
      '--remote-debugging-port=0',
      `--user-data-dir=${join(WEB_ROOT, 'node_modules', '.cache', 'ff-runtime-profile')}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-gpu',
      '--force-device-scale-factor=1',
      `--window-size=${args.width},${args.height}`,
      'about:blank',
    ],
    { stdio: ['ignore', 'ignore', 'pipe'] },
  );

  let wsUrl = null;
  let chromeStderr = '';
  chrome.stderr.setEncoding('utf8');
  chrome.stderr.on('data', (chunk) => {
    chromeStderr += chunk;
    const match = chunk.match(/DevTools listening on (ws:\/\/\S+)/);
    if (match) wsUrl = match[1];
  });
  const deadline = Date.now() + 25_000;
  while (!wsUrl && Date.now() < deadline) await sleep(100);
  if (!wsUrl) {
    throw new Error(`Chrome did not expose a DevTools endpoint.\n${chromeStderr.slice(-800)}`);
  }

  const cdp = new Cdp(wsUrl);
  await cdp.connect();
  const { targetInfos } = await cdp.send('Target.getTargets');
  const page = targetInfos.find((target) => target.type === 'page');
  const { sessionId } = await cdp.send('Target.attachToTarget', {
    targetId: page.targetId,
    flatten: true,
  });
  cdp.sessionId = sessionId;
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Log.enable');
  await cdp.send('Network.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: args.width,
    height: args.height,
    deviceScaleFactor: 1,
    mobile: false,
  });

  let problems = [];
  let failedRequests = [];
  cdp.on('Runtime.consoleAPICalled', (params) => {
    if (params.type !== 'error' && params.type !== 'assert') return;
    const text = params.args
      .map((arg) => String(arg.value ?? arg.description ?? ''))
      .join(' ')
      .slice(0, 240);
    // React's dev-only warnings and the expected sandbox notices are not errors.
    if (/React Router Future Flag/.test(text)) return;
    problems.push(text);
  });
  cdp.on('Log.entryAdded', (params) => {
    if (params.entry.level === 'error') problems.push(String(params.entry.text).slice(0, 240));
  });
  cdp.on('Network.loadingFailed', (params) => {
    if (params.errorText) failedRequests.push(params.errorText);
  });

  const failures = [];

  for (const theme of ['light', 'dark']) {
    const expected = theme === 'light' ? LIGHT : DARK;
    for (const route of ROUTES) {
      problems = [];
      failedRequests = [];

      await navigate(cdp, `${base}/login`);
      await evaluate(
        cdp,
        `(() => {
          localStorage.clear();
          localStorage.setItem('flowfarmaa_theme', ${JSON.stringify(theme)});
          ${route.session
            ? `localStorage.setItem('flowfarmaa_auth_v1', JSON.stringify({
                user: ${JSON.stringify(SESSIONS[route.session])},
                accessToken: 'audit-access',
                refreshToken: 'audit-refresh',
              }));`
            : ''}
          return true;
        })()`,
      );

      await navigate(cdp, `${base}${route.path}`);
      await sleep(1500);

      const probe = await evaluate(cdp, PROBE);
      const issues = [];

      if (probe.theme !== theme) {
        issues.push(`theme is ${probe.theme}, expected ${theme}`);
      }
      const expectedTitle =
        route.path === '/login' || route.path === '/register'
          ? `${route.page}. FlowFarmaa`
          : `${route.page}. FlowFarmaa`;
      if (probe.title !== expectedTitle) {
        issues.push(`tab title is "${probe.title}", expected "${expectedTitle}"`);
      }
      if (probe.h1Count !== 1) {
        issues.push(`${probe.h1Count} h1 elements, expected 1`);
      } else if (probe.h1 !== route.page) {
        issues.push(`h1 is "${probe.h1}", expected "${route.page}"`);
      }
      if (probe.bodyBg !== expected.page) {
        issues.push(`body background is ${probe.bodyBg}, expected ${expected.page}`);
      }
      if (probe.bodyColor !== expected.text) {
        issues.push(`body text is ${probe.bodyColor}, expected ${expected.text}`);
      }
      if (probe.font !== 'IBM Plex Sans') {
        issues.push(`font is "${probe.font}", expected IBM Plex Sans`);
      }
      if (probe.fontLoaded === false) {
        issues.push('IBM Plex Sans is declared but no font face finished loading');
      }
      if (problems.length > 0) {
        issues.push(`console errors: ${problems.slice(0, 3).join(' | ')}`);
      }
      if (failedRequests.length > 0) {
        issues.push(`failed requests: ${[...new Set(failedRequests)].slice(0, 3).join(' | ')}`);
      }

      const label = `${theme.padEnd(5)} ${route.path}`;
      if (issues.length > 0) {
        failures.push({ label, issues });
        console.log(`FAIL  ${label}`);
        for (const issue of issues) console.log(`        ${issue}`);
      } else {
        console.log(`ok    ${label}`);
      }
    }
  }

  cdp.close();
  chrome.kill();
  server.close();

  if (failures.length > 0) {
    console.error(`\n${failures.length} route(s) failed the runtime audit.`);
    process.exitCode = 1;
    return;
  }
  console.log(`\nRuntime audit clean on ${ROUTES.length} routes in both themes.`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
