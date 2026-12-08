# FlowFarmaa

Hospital outpatient pharmacy and cold-chain system. Educational portfolio project. All data is fictional. Never add real personal, medical, or drug-safety data, and never present this as usable for clinical decisions.

Live demo: https://fiyoraa.github.io/FlowFarmaa/ (static sandbox mode, no backend)

@DESIGN.md

## Read this first

- For any UI, layout, styling, or copy change, follow `DESIGN.md`. If one of its rules conflicts with a quick fix, the rule wins.
- For design work, do not change backend logic, API contracts, the database schema, or business rules.
- Before large changes, state a short plan and wait for confirmation. Prefer small, focused commits.
- Never report work as done without running typecheck, lint, and tests, and for UI work without checking screenshots.

## Stack

- Backend (`apps/api`): TypeScript strict, Node.js 20+, NestJS 11, Prisma 6 with PostgreSQL 16, Mongoose 8 with MongoDB 7, Zod and class-validator, Swagger.
- Frontend (`apps/web`): React 18, Vite 6, Tailwind CSS, React Router 6, TanStack Query 5, Recharts 2.
- Tooling: Vitest, Supertest, React Testing Library, ESLint, Prettier, Docker Compose, GitHub Actions (CI and GitHub Pages deploy).

## Repository layout

```
apps/api        NestJS API
apps/web        React app (also runs in static sandbox mode)
docs/           ERD, workflows, business rules, data dictionary, API, ADRs, design docs
scripts/        simulate-sensors.ts (fake fridge readings)
```

## Commands

```bash
docker compose up --build              # full stack with seed data
npm install
npm run db:migrate
npm run db:seed
npm run dev                            # API and web
npm run typecheck
npm run lint
npm test
npm run build
npm run simulate:sensors -- --fail FRIDGE-A1
```

Web app: http://localhost:5173. Swagger: http://localhost:3000/api/docs. Health: http://localhost:3000/health.

If a script name differs in `package.json`, trust `package.json` and tell me.

## Domain rules that must never break

1. **Stock changes only through the inventory service.** Every change to `quantity_on_hand` or `quantity_reserved` writes an append-only ledger entry in the same transaction. Ledger totals must always match batch quantities.
2. **No overselling.** FEFO reservation uses atomic conditional updates or `SELECT ... FOR UPDATE` with consistent lock ordering. Reservation across a prescription is all or nothing.
3. **No overbooking.** Pickup slot capacity is enforced atomically under concurrent requests.
4. **State machines.** Prescriptions and pickup bookings only move through valid transitions. Every transition is written to status history and to the MongoDB audit log.
5. **Safety checks.** Allergy conflicts and major interactions block verification unless the pharmacist gives an override reason, which is audit-logged.
6. **Controlled drugs** need a second, different pharmacist. The same user can never be both approvers.
7. **Cold chain.** A sustained out-of-range reading creates one excursion event, quarantines affected batches, re-allocates active reservations where possible, and flags prescriptions and pickups that cannot be fulfilled. Handling must be idempotent.
8. **Scoping.** Pharmacists and admins only see their own depot. Patients only see their own data. Enforce this in the service layer, not only in the UI.
9. **Server-side enforcement.** Business rules live in the backend. The UI mirrors them but never replaces them.

## Code conventions

- TypeScript strict everywhere. No `any` without a comment explaining why.
- No business logic in controllers. Controllers call services. Services own rules and transactions.
- Validate all input. Use DTOs for input and output. Never return password hashes, token hashes, or internal fields.
- Error format: `{ "error": { "code": "INSUFFICIENT_STOCK", "message": "..." } }`. The UI maps codes to friendly messages and never shows raw codes.
- Environment variables go in `.env` files. Commit only `.env.example`. Never commit secrets or API keys.
- Conventional Commits: `feat:`, `fix:`, `refactor:`, `docs:`, `test:`, `chore:`.
- Add or update tests for every behavior change. Concurrency behavior (reservation and slot booking) needs integration tests against real PostgreSQL.
- Record significant decisions as a short ADR in `docs/decisions/`.

## Frontend rules

- Keep the static sandbox mode working. Without `VITE_API_URL`, the app runs an in-browser sandbox with all demo accounts and the "Simulate fridge failure" control.
- Use design tokens and shared components. Do not hard-code colors, spacing, or radius values in components.
- Map status enums to human labels in one central file. Use a plural helper for counts.
- Every data view needs loading, empty, and error states.
- Do not use em dashes or en dashes anywhere in UI text, seed data, error messages, or docs. Rewrite the sentence instead. A test should fail the build if one appears in `apps/web/src` or the seed files.
- Sentence case for headings, labels, and buttons. Buttons name the action. No emoji, no marketing words, no all-caps labels.
- Use one interface language across the app.

## UI work checklist

For any UI task:

1. Name the role and the job the screen serves.
2. Show a short wireframe (ASCII is fine) before building.
3. Implement with tokens and shared components.
4. Capture screenshots at 1440 px and 390 px, in light and dark, and look at them.
5. Score the screen with the rubric in `DESIGN.md` section 12 and fix the weakest lines.
6. Run typecheck, lint, tests, and the build. Confirm the GitHub Pages sandbox build still works.

## Things not to do

- Do not edit generated files or applied migrations. Add a new migration instead.
- Do not add heavy dependencies without asking.
- Do not weaken or delete tests to make a change pass.
- Do not bypass the inventory service to change stock.
- Do not commit `.env`, keys, or tokens. Demo keys already in the README are fictional and fine.
- Do not claim a feature works unless you ran it.

## Demo data

All demo accounts use the password `DemoPass123!`. Accounts and refrigerator sensor keys are listed in `README.md` and are fictional.
