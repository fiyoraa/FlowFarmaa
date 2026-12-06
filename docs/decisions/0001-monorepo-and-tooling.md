# ADR 0001: Monorepo Structure, Tooling, and Error Envelope

- **Status:** Accepted
- **Date:** 2026-12-07

## Context

FlowFarmaa requires a NestJS REST API (`apps/api`) backed by PostgreSQL (Prisma) and MongoDB (Mongoose), alongside a React + Vite + Tailwind CSS frontend (`apps/web`), all written in strict TypeScript (`strict: true`).

## Decisions

1. **npm Workspaces Monorepo:** Use native `npm` workspaces (`apps/*`) with a single root `package.json`, `tsconfig.base.json`, ESLint 9 flat config, and Prettier config. This avoids extra build-orchestration tooling while keeping unified `lint`, `typecheck`, `test`, `build`, and `dev` scripts.
2. **Vitest + SWC for Both Workspaces:** Use Vitest across both `apps/web` (jsdom + Testing Library) and `apps/api` (`unplugin-swc` + `@swc/core` for NestJS decorator metadata) so one test runner handles unit and Supertest API tests consistently.
3. **Prisma 6 + Mongoose Polyglot Foundation:** Pin Prisma `^6.6.0` (retaining `datasource.url = env("DATABASE_URL")` in `schema.prisma`) for relational transactional integrity and keep `PrismaService` connection lazy on startup so the API still boots cleanly and reports degraded `/health` status if PostgreSQL is temporarily unreachable.
4. **Standard Error Envelope:** Register a global NestJS exception filter (`AllExceptionsFilter`) so every error response uses `{ "error": { "code": "...", "message": "..." } }` as required by `AGENTS.md`.

## Consequences

- Contributors only need Node.js 20+ and npm to run the entire workspace.
- Both apps share consistent formatting, linting, and strict TypeScript compiler checks from Phase 0 onward.
