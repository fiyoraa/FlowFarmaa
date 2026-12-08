#!/usr/bin/env node
/**
 * Text-only layout check at 390 px.
 *
 * Serves the built web app, drives system Chrome or Edge through the DevTools
 * Protocol using Node's built-in WebSocket (no extra dependency, no
 * screenshots), and reports every element wider than the viewport on each
 * route. Exits non-zero when a route overflows, so it can gate a stage.
 *
 * Usage:
 *   npm run check:overflow --workspace=@flowfarmaa/web
 *   npm run check:overflow --workspace=@flowfarmaa/web -- --width=1440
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

// The demo sessions the app stores under flowfarmaa_auth_v1.
const SESSIONS = {
  pharmacist: {
    id: '00000000-0000-4000-8002-000000000002',
    email: 'pharmacist1.depota@flowfarmaa.test',
    fullName: 'Maya Putri',
    role: 'PHARMACIST',
    pharmacyId: '00000000-0000-4000-8001-000000000001',
    patientId: null,
    medicalRecordNumber: null,
    licenseNumber: 'SIPA-FICT-002',
  },
  admin: {
    id: '00000000-0000-4000-8002-000000000006',
    email: 'admin.depota@flowfarmaa.test',
    fullName: 'Rina Kusuma',
    role: 'PHARMACY_ADMIN',
    pharmacyId: '00000000-0000-4000-8001-000000000001',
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

const ROUTES = [
  { name: 'sign in', path: '/login', session: null },
  { name: 'register', path: '/register', session: null },
  { name: 'prescription queue', path: '/pharmacist', session: 'pharmacist' },
  { name: 'counter pickups', path: '/pharmacist/pickups', session: 'pharmacist' },
  { name: 'analytics', path: '/admin/dashboard', session: 'admin' },
  { name: 'cold chain', path: '/admin/cold-chain', session: 'admin' },
  { name: 'inventory', path: '/admin/batches', session: 'admin' },
  { name: 'stock ledger', path: '/admin/ledger', session: 'admin' },
  { name: 'counters and slots', path: '/admin/pickup', session: 'admin' },
  { name: 'drug formulary', path: '/admin/drugs', session: 'admin' },
  { name: 'my prescriptions (patient)', path: '/patient', session: 'patient' },
  { name: 'my prescriptions (doctor)', path: '/doctor', session: 'doctor' },
  { name: 'new prescription', path: '/doctor/new', session: 'doctor' },
  { name: 'notifications', path: '/notifications', session: 'pharmacist' },
];

const OVERFLOW_PROBE = `(() => {
  const viewport = window.innerWidth;
  const offenders = [];
  for (const element of document.querySelectorAll('body *')) {
    const rect = element.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) continue;
    // Elements inside a scroll container are allowed to be wider.
    let scroller = element.parentElement;
    let insideScroller = false;
    while (scroller) {
      const style = getComputedStyle(scroller);
      if (style.overflowX === 'auto' || style.overflowX === 'scroll') { insideScroller = true; break; }
      scroller = scroller.parentElement;
    }
    const right = rect.right + window.scrollX;
    const over = Math.max(right - viewport, rect.width - viewport);
    if (over > 1 && !insideScroller) {
      offenders.push({
        tag: element.tagName.toLowerCase(),
        className: typeof element.className === 'string' ? element.className.slice(0, 90) : '',
        over: Math.round(over),
      });
    }
  }
  offenders.sort((a, b) => b.over - a.over);
  return {
    viewport,
    documentWidth: document.documentElement.scrollWidth,
    bodyWidth: document.body.scrollWidth,
    horizontalScroll: document.documentElement.scrollWidth > viewport + 1,
    offenders: offenders.slice(0, 6),
  };
})()`;

function parseArgs(argv) {
  const args = { width: 390, height: 844, selftest: false };
  for (const arg of argv) {
    if (arg.startsWith('--width=')) args.width = Number(arg.split('=')[1]);
    if (arg.startsWith('--height=')) args.height = Number(arg.split('=')[1]);
    // --selftest injects a known 2000 px element and expects the probe to catch it.
    if (arg === '--selftest') args.selftest = true;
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
      if (message.method && this.listeners.has(message.method)) {
        for (const fn of this.listeners.get(message.method)) fn(message.params);
      }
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

  once(method) {
    return new Promise((done) => {
      const set = this.listeners.get(method) ?? new Set();
      const fn = (params) => {
        set.delete(fn);
        done(params);
      };
      set.add(fn);
      this.listeners.set(method, set);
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
  await sleep(400);
}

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
      `--user-data-dir=${join(WEB_ROOT, 'node_modules', '.cache', 'ff-overflow-profile')}`,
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
  chrome.stderr.setEncoding('utf8');
  chrome.stderr.on('data', (chunk) => {
    const match = chunk.match(/DevTools listening on (ws:\/\/\S+)/);
    if (match) wsUrl = match[1];
  });
  const deadline = Date.now() + 25_000;
  while (!wsUrl && Date.now() < deadline) await sleep(100);
  if (!wsUrl) throw new Error('Chrome did not expose a DevTools endpoint');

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
  // mobile:false on purpose. Under mobile emulation Chrome shrinks the layout
  // viewport to fit wide content instead of overflowing it, which makes the
  // probe a guaranteed pass. A fixed desktop layout viewport at 390 px is the
  // honest test of whether the CSS itself fits.
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: args.width,
    height: args.height,
    deviceScaleFactor: 1,
    mobile: false,
    screenWidth: args.width,
    screenHeight: args.height,
  });

  const failures = [];

  for (const route of ROUTES) {
    await navigate(cdp, `${base}/login`);
    await evaluate(
      cdp,
      `(() => {
        localStorage.setItem('flowfarmaa_theme', 'light');
        ${route.session
          ? `localStorage.setItem('flowfarmaa_auth_v1', JSON.stringify({
              user: ${JSON.stringify(SESSIONS[route.session])},
              accessToken: 'probe-access',
              refreshToken: 'probe-refresh',
            }));`
          : "localStorage.removeItem('flowfarmaa_auth_v1');"}
        return true;
      })()`,
    );

    await navigate(cdp, `${base}${route.path}`);
    // Let the sandbox resolve and the layout settle.
    await sleep(1400);

    if (args.selftest) {
      await evaluate(
        cdp,
        `(() => {
          const probe = document.createElement('div');
          probe.id = 'overflow-selftest';
          probe.style.cssText = 'width:2000px;height:4px;';
          document.body.appendChild(probe);
          return true;
        })()`,
      );
    }

    const result = await evaluate(cdp, OVERFLOW_PROBE);
    const label = `${route.name} (${route.path}) at ${result.viewport} px`;
    if (result.horizontalScroll) {
      failures.push({
        label,
        documentWidth: result.documentWidth,
        offenders: result.offenders,
      });
      console.log(`FAIL  ${label}: page scrolls to ${result.documentWidth} px`);
      for (const offender of result.offenders) {
        console.log(`        <${offender.tag}> +${offender.over} px  ${offender.className}`);
      }
    } else {
      console.log(`ok    ${label}`);
    }
  }

  cdp.close();
  chrome.kill();
  server.close();

  if (failures.length > 0) {
    console.error(`\n${failures.length} route(s) overflow at ${args.width} px.`);
    process.exit(1);
  }
  console.log(`\nNo horizontal overflow on ${ROUTES.length} routes at ${args.width} px.`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
