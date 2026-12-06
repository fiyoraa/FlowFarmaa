# ADR 0007: GitHub Pages (`github.io`) Static Deployment & Client-Side Demo Sandbox

- **Status:** Accepted
- **Date:** 2026-12-07
- **Deciders:** FlowFarmaa Engineering

## Context

`github.io` (GitHub Pages) hosts static HTML/JS/CSS assets only and cannot execute a Node.js backend, PostgreSQL, or MongoDB server. At the same time, recruiters and interviewers opening the portfolio link directly on `github.io` expect to log in with the demo accounts, step through Doctor → Pharmacist → Patient → Admin workflows, and test the Cold-Chain Excursion reaction immediately—even if no remote Render/Railway backend is spun up or waking from sleep.

## Decision

1. **Dynamic Vite base path & SPA `404.html` redirect:**
   - `apps/web/vite.config.ts` reads `VITE_BASE_PATH` and generates a tailored `dist/404.html` alongside `BrowserRouter basename={import.meta.env.BASE_URL}` in `main.tsx` so deep links and page refreshes work seamlessly on both `<username>.github.io/<repo>/` and root `<username>.github.io/`.
2. **Optional Static Demo Sandbox (`VITE_DEMO_MODE`):**
   - `apps/web/src/api/client.ts` delegates requests to an in-browser stateful adapter (`apps/web/src/api/demo-sandbox.ts`) **only** when `VITE_DEMO_MODE=true` or when hosted on `*.github.io` without `VITE_API_URL`.
   - Local development (`npm run dev`), Vitest suites, Docker Compose, and live cloud deployments (`VITE_API_URL` configured) bypass the sandbox completely and communicate with the NestJS REST API.
3. **GitHub Actions Pages workflow (`.github/workflows/deploy-pages.yml`):**
   - Automatically builds `@flowfarmaa/web` with the repository's `VITE_BASE_PATH` on push to `main` and publishes `apps/web/dist` via `actions/deploy-pages@v4`. Setting the repository variable `VITE_API_URL` seamlessly switches the same workflow to live-backend mode.

## Consequences

- **Positive:** Zero-cost always-on interactive portfolio demo on `github.io` with zero cold-start latency, while keeping 100% real PostgreSQL/MongoDB API enforcement in Docker and cloud deployments.
- **Trade-off:** Static demo sandbox simulates persistence in `sessionStorage`/memory per browser tab and does not replace real multi-user concurrency tests (`apps/api/test/inventory-postgres-concurrency.e2e-spec.ts`).
