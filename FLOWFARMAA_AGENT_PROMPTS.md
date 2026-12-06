# FlowFarmaa: AI Agent Prompt Pack

How to use this file:

1. Create an empty GitHub repo called `flowfarmaa` and open it in your AI coding agent (Claude Code, Cursor, Codex, etc.).
2. Copy **Part 1 (Master Brief)** into a file named `AGENTS.md` (or `CLAUDE.md` for Claude Code) at the repo root. The agent reads it in every session.
3. Paste **one phase prompt at a time** from Part 2. Review the result, run it yourself, commit, then move to the next phase.
4. Never paste all phases at once. Small steps keep the code reviewable and you in control.

**MVP cut line:** after Phase 4 the project is already presentable (inventory engine + prescription workflow + pickup booking). Phases 5 to 7 add the cold-chain feature, the UI polish, and deployment.

---

# PART 1: MASTER BRIEF (save as AGENTS.md)

## Role

You are a senior full-stack engineer and mentor. You are helping a fifth-semester Information Systems student build a portfolio project to apply for IT / Information Systems internships. Code quality, documentation, and the ability of the student to explain every decision matter more than feature count. Write code the student can understand and defend in an interview. Explain non-obvious decisions in short comments or in `docs/`.

## Project

**FlowFarmaa** is a hospital outpatient pharmacy system: e-prescription processing, drug inventory with batch tracking, pickup slot booking, and cold-chain monitoring for temperature-sensitive drugs.

The flow in one paragraph: a doctor submits an e-prescription. A pharmacist verifies it (stock, allergies, interactions), and the system reserves stock from the right batches. The prescription is prepared and marked ready. The patient books a pickup slot at a pharmacy counter to avoid long queues. The pharmacist dispenses, and stock is deducted. In parallel, refrigerator temperature readings stream into MongoDB. If a refrigerator holding insulin or biologics goes out of range, the affected batches are quarantined, active reservations are re-allocated to other batches where possible, and anything that cannot be fulfilled is flagged for the pharmacist.

This is a system with real constraints: limited stock, batch expiry, concurrent reservations, controlled-drug rules, service-time targets, and a multi-step workflow. The cross-database cold-chain reaction is the signature feature.

All data is fictional seed data. Never use real personal, medical, or drug-safety data. The interaction and allergy data is simplified and fictional. Add a clear disclaimer in the README that this is an educational portfolio project and must not be used for clinical decisions.

## Tech stack (do not change without asking)

- **Language:** TypeScript everywhere, `strict: true`.
- **Backend:** Node.js 20+, NestJS (or Express if you justify it), REST API.
- **Relational DB:** PostgreSQL with Prisma ORM and migrations. Source of truth for users, patients, drugs, batches, stock ledger, prescriptions, reservations, pickup slots and bookings.
- **Document DB:** MongoDB with Mongoose. Used for temperature logs (high-volume, append-only), excursion events, and audit logs.
- **Auth:** JWT access token + refresh token, password hashing with argon2 or bcrypt, role-based access control.
- **Validation:** Zod or class-validator on every input.
- **API docs:** OpenAPI / Swagger generated from code.
- **Frontend:** React + Vite + Tailwind CSS + React Router, TanStack Query, Recharts.
- **Testing:** Vitest or Jest, Supertest for API tests.
- **DevOps:** Docker Compose for local dev, GitHub Actions for CI (lint, typecheck, test, build).
- **Deploy targets:** Frontend on Vercel or Netlify. Backend on Render or Railway. PostgreSQL on Neon or Supabase. MongoDB on Atlas free tier.

## Monorepo structure

```
flowfarmaa/
├── apps/
│   ├── api/          # NestJS backend
│   └── web/          # React frontend
├── docs/
│   ├── erd.md              # Mermaid ER diagram
│   ├── workflows.md        # Mermaid flow/state diagrams
│   ├── data-dictionary.md
│   ├── business-rules.md
│   ├── decisions/          # short ADRs (architecture decision records)
│   ├── api.md              # link to Swagger + example requests
│   └── interview-notes.md
├── scripts/
│   └── simulate-sensors.ts # fake temperature data generator
├── docker-compose.yml
├── AGENTS.md
└── README.md
```

## Roles

| Role             | Can do                                                                                                                                                                     |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `PATIENT`        | Register/log in, view own prescriptions and status, book/cancel a pickup slot for a READY prescription, view notifications                                                 |
| `DOCTOR`         | Create and cancel e-prescriptions for patients, view own prescriptions                                                                                                     |
| `PHARMACIST`     | View the prescription queue, verify/reject, prepare, mark ready, dispense, second-approve controlled drugs, record stock in/out                                            |
| `PHARMACY_ADMIN` | Everything a pharmacist can, plus manage drugs, batches, refrigerators, pickup slots, resolve cold-chain excursions, view dashboards, run stock adjustments (stock opname) |

Pharmacists and admins are scoped to their own pharmacy (a hospital may have more than one pharmacy depot). Enforce scoping in the service layer.

## Core domain rules (must be enforced in the backend, never only in the UI)

**Prescription workflow**

1. A prescription has one or more items (drug, dose, frequency, quantity, instructions) and an `is_compounded` flag. Status workflow:
   `SUBMITTED -> VERIFIED -> PREPARING -> READY -> DISPENSED`
   Side states: `REJECTED` (from SUBMITTED), `CANCELLED`, `EXPIRED` (from VERIFIED/PREPARING/READY), `NEEDS_ATTENTION` (from VERIFIED/PREPARING/READY, caused by stock or cold-chain problems; returns to VERIFIED after the pharmacist re-verifies). Invalid transitions must be rejected. Every transition is stored in a status history table and an audit log in MongoDB.
2. A prescription that is not dispensed within a configurable validity period (default 3 days) becomes `EXPIRED` and its reservations are released.

**Verification and safety checks**

3. On verification, the pharmacist must pass these checks: stock available, patient allergy check, drug-drug interaction check. A conflict with an allergy or a `MAJOR` interaction blocks verification unless the pharmacist provides an override reason, which is audit-logged. `MODERATE` interactions produce a warning only.
4. **Controlled drugs** (flagged on the drug record, for example narcotics/psychotropics in the fictional seed data): dispensing requires approval by a **second, different pharmacist**. The same user can never be both approvers. Quantity per prescription is capped by a configurable limit. Every movement is written to an immutable audit trail.

**Inventory**

5. Stock is tracked per **batch** (batch number, drug, expiry date, `quantity_on_hand`, `quantity_reserved`, storage location, status `AVAILABLE | QUARANTINED | EXPIRED | DEPLETED`). Available quantity = `quantity_on_hand - quantity_reserved`.
6. Every stock change creates an **append-only ledger entry** (`RECEIVE | RESERVE | RELEASE | DISPENSE | ADJUST | DISCARD`) with who, why, and the related prescription if any. Invariant: for every batch, the ledger sums must match `quantity_on_hand` and `quantity_reserved`. Never update quantities without a ledger entry in the same transaction.
7. On verification, **reserve stock using FEFO** (first expiring, first out) across batches that are `AVAILABLE`, not expired, and have a minimum remaining shelf life (configurable, default 30 days). A reservation may span several batches. Fail with a clear error if stock is insufficient.
8. **No overselling.** Concurrent verifications must never reserve more than what is available. Use atomic conditional updates (`UPDATE ... WHERE on_hand - reserved >= n`) or `SELECT ... FOR UPDATE` in a transaction, with consistent lock ordering to avoid deadlocks.
9. Reservations that are not dispensed within a configurable window after the prescription becomes READY (default 24 hours) are released automatically.
10. Low-stock alerts when available quantity drops below the drug's reorder level, and near-expiry alerts for batches expiring within 60 days.

**Pickup slot booking**

11. A pickup slot belongs to one pharmacy counter, a date, a start/end time, and has a `capacity`. A patient can book a slot only for a prescription in `READY` status, and only one active pickup booking per prescription.
12. **No overbooking.** Concurrent booking requests must never push `booked` above `capacity`.
13. Pickup booking status: `CONFIRMED -> CHECKED_IN -> COMPLETED`, with `CANCELLED` and `NO_SHOW` as terminal states. Cancel is allowed until a configurable cutoff (default 30 minutes before the slot). A scheduled job marks past `CONFIRMED` bookings as `NO_SHOW`.

**Service-time tracking**

14. Record timestamps for each prescription stage and compute waiting time from `SUBMITTED` to `DISPENSED`. Targets are configurable, default 30 minutes for non-compounded and 60 minutes for compounded prescriptions (these are commonly cited hospital pharmacy service targets in Indonesia; the student should verify the current official reference before quoting it in the README).

**Cold chain**

15. Drugs can be flagged `requires_cold_chain`. Such batches must be stored in a refrigerator with a safe range (default 2-8 °C).
16. If readings stay out of range longer than a configurable duration (default 30 minutes), create an excursion event and, in one PostgreSQL transaction:
    - set all `AVAILABLE` batches in that refrigerator to `QUARANTINED`,
    - for each active reservation on those batches, try to **re-allocate** from other available batches (FEFO),
    - if re-allocation is impossible, mark the affected prescription `NEEDS_ATTENTION`, flag any pickup booking as `AT_RISK`,
    - create in-app notifications for pharmacists, the pharmacy admin, and affected patients.
17. A pharmacy admin resolves an excursion per batch: `DISCARD` (stock written off with ledger entry and reason) or `RELEASE` (back to `AVAILABLE`).

**Audit**

18. Every important write action creates an audit log entry (who, what, when, before/after) in MongoDB.

## Engineering conventions

- Conventional Commits (`feat:`, `fix:`, `docs:`, `test:`, `chore:`). Small, focused commits.
- No business logic in controllers. Use a service layer + Prisma access.
- DTOs for all input and output. Never leak password hashes or internal fields.
- Consistent error format: `{ "error": { "code": "INSUFFICIENT_STOCK", "message": "..." } }`.
- Environment variables via `.env` with a committed `.env.example`. Never commit secrets.
- Every phase must end with: passing typecheck, passing lint, passing tests for new logic, updated docs, and an updated README progress checklist.
- Prefer clarity over cleverness. If you make a significant decision, add a short ADR in `docs/decisions/`.
- If a requirement is ambiguous, state your assumption in one or two lines and continue. Ask only when the choice would be expensive to reverse.

## Definition of done for the whole project

- One command (`docker compose up`) starts API, web, PostgreSQL, and MongoDB with seed data.
- Live demo is deployed with demo accounts shown on the login page.
- README has: problem statement, screenshots/GIF, architecture diagram, ERD, feature list, tech stack, local setup in 5 steps or fewer, API docs link, and a "design decisions" section.
- A concurrency test proves that 30 parallel prescription verifications, each reserving 5 units from a stock of 100, result in exactly 20 successes and 10 `INSUFFICIENT_STOCK` errors, with consistent ledger totals.
- A concurrency test proves that 50 parallel pickup bookings on a slot with capacity 10 result in exactly 10 successes.
- CI is green.

---

# PART 2: PHASE PROMPTS (paste one at a time)

## Phase 0: Repository setup

```
Read AGENTS.md fully before doing anything.

Phase 0 goal: set up the monorepo foundation. Do not implement business features yet.

Tasks:
1. Create the monorepo structure from AGENTS.md with apps/api (NestJS, TypeScript strict) and apps/web (React + Vite + Tailwind, TypeScript strict).
2. Add docker-compose.yml with PostgreSQL, MongoDB, and the api service wired via environment variables. Add .env.example for each app.
3. Configure ESLint, Prettier, and a shared tsconfig base. Add npm scripts at the root: dev, build, lint, typecheck, test.
4. Add a GitHub Actions workflow that runs lint, typecheck, test, and build on every push and pull request.
5. Add a GET /health endpoint that reports API status plus connectivity to PostgreSQL and MongoDB.
6. Write a first README with the project description, the educational-use disclaimer, and a progress checklist for all phases (all unchecked except Phase 0).

Acceptance criteria:
- `docker compose up` starts all services and /health returns OK for both databases.
- CI passes on a clean clone.
- Explain at the end what you created and how I run it.
```

## Phase 1: Database design, documentation, and seed data

```
Phase 1 goal: design the data layer before writing features. This phase is about showing strong database design.

Tasks:
1. Design the PostgreSQL schema in Prisma for: users, pharmacies, patients (with fictional medical record number), patient_allergies, drugs (generic name, form, strength, drug_class, is_controlled, requires_cold_chain, reorder_level), drug_interactions (drug_a, drug_b, severity MINOR/MODERATE/MAJOR, note), storage_locations/refrigerators, batches, stock_ledger (append-only), prescriptions, prescription_items, reservations (item -> batch allocations), prescription_status_history, pickup_counters, pickup_slots, pickup_bookings, notifications.
   Use proper foreign keys, unique constraints, check constraints where possible (quantity_on_hand >= 0, quantity_reserved >= 0, quantity_reserved <= quantity_on_hand, capacity > 0, booked <= capacity), enums for statuses, and indexes for the main query patterns (batches by drug + expiry for FEFO, prescriptions by status + pharmacy, slots by date + counter, ledger by batch).
2. Design MongoDB collections with Mongoose: temperature_logs (refrigeratorId, temperature, recordedAt, with TTL or time-series approach), excursion_events, audit_logs. Write an ADR explaining why these belong in MongoDB and not PostgreSQL (high-volume append-only data, flexible audit payloads) and what stays in PostgreSQL (transactional integrity).
3. Create the first Prisma migration.
4. Write docs/erd.md with a Mermaid ER diagram, docs/data-dictionary.md describing every table and column, and docs/business-rules.md translating the 18 domain rules from AGENTS.md into numbered, testable rules.
5. Write docs/workflows.md with Mermaid diagrams: prescription state machine, pickup booking state machine, FEFO reservation flow, and the cold-chain excursion flow across both databases.
6. Write a seed script with fictional data: 1 hospital with 2 pharmacy depots, ~25 drugs (include 3 controlled drugs, 4 cold-chain drugs such as insulin-like products, and several with allergy/interaction relations), ~50 batches with varied expiry dates (include some near expiry, one already expired, one low-stock), 4 refrigerators, 3 pickup counters with slots for the next 7 days, ~15 patients with some allergies, and demo users for each role (document credentials in README as demo-only). Use clearly fictional drug names or generic names only, with fake quantities.

Acceptance criteria:
- `npx prisma migrate dev` and the seed script run cleanly on an empty database.
- Diagrams render correctly in GitHub Markdown.
- Summarize the 3 most important design decisions I should be able to explain in an interview.
```

## Phase 2: Authentication and authorization

```
Phase 2 goal: secure access with JWT and role-based access control.

Tasks:
1. Implement register (PATIENT only, linked to an existing patient record by MRN + date of birth in the seed data), login, refresh token, logout, and GET /auth/me. Hash passwords with argon2 or bcrypt. Store refresh tokens hashed and support rotation.
2. Implement RBAC with guards/decorators for PATIENT, DOCTOR, PHARMACIST, PHARMACY_ADMIN. Scope pharmacists and admins to their own pharmacy in the service layer. Patients can only ever access their own data.
3. Add rate limiting on auth endpoints, request validation, and helmet/CORS configuration.
4. Write audit log entries for login success/failure and for role-restricted actions.
5. Document endpoints in Swagger with auth support.
6. Write API tests (Supertest): successful login, wrong password, expired/invalid token, role violation, cross-pharmacy access denied, patient trying to read another patient's prescription.

Acceptance criteria:
- All auth tests pass.
- No endpoint returns password hashes or token hashes.
- Add a short ADR on token strategy (lifetime, rotation, storage).
```

## Phase 3: Inventory engine (technical core, part 1)

```
Phase 3 goal: implement the inventory engine with correct concurrency and an auditable stock ledger. This is the most important technical phase.

Tasks:
1. Drugs and batches: CRUD for PHARMACY_ADMIN with validation. Receiving stock creates a RECEIVE ledger entry in the same transaction.
2. Stock ledger: implement a single inventory service that is the ONLY place allowed to change quantity_on_hand or quantity_reserved. Every change writes a ledger entry in the same transaction (business rule 6).
3. FEFO reservation: reserve(drugId, quantity, prescriptionItemId) allocates across batches (earliest expiry first, only AVAILABLE, not expired, minimum shelf life respected), possibly spanning several batches, atomically and without overselling (rule 8). Use atomic conditional updates or SELECT ... FOR UPDATE with consistent lock ordering. Also implement release(reservation), dispense(reservation), adjust(batch, delta, reason) for stock opname, and discard(batch, reason).
4. Scheduled jobs: flip expired batches to EXPIRED, release stale reservations (rule 9), and generate low-stock and near-expiry notifications (rule 10).
5. Endpoints for stock overview (per drug, per batch), ledger history with filters and pagination, and stock adjustment.
6. Tests:
   - Unit tests for FEFO allocation (single batch, multiple batches, skipping expired and quarantined batches, minimum shelf life).
   - Integration test: 30 parallel reservations of 5 units each against total stock of 100 must produce exactly 20 successes and 10 INSUFFICIENT_STOCK errors, and no negative or inconsistent quantities.
   - Ledger invariant test: after a random sequence of operations, for every batch the ledger sums equal quantity_on_hand and quantity_reserved.

Acceptance criteria:
- The concurrency test passes reliably (run it 10 times).
- No code path outside the inventory service changes stock quantities.
- Explain in plain language, in the final message, how overselling is prevented and why the ledger exists, as if teaching me for an interview.
```

## Phase 4: Prescription workflow and pickup booking (technical core, part 2)

```
Phase 4 goal: implement the prescription workflow, safety checks, controlled-drug rules, and pickup slot booking on top of the inventory engine.

Tasks:
1. Prescriptions: DOCTOR creates a prescription with items for a patient. Implement a prescription state machine as a dedicated, unit-tested module (business rule 1). Write every transition to prescription_status_history and the MongoDB audit log, with timestamps usable for service-time calculation (rule 14).
2. Verification: PHARMACIST verifies a prescription. Run the allergy check and drug interaction check (rule 3), including the override-with-reason flow. On success, reserve stock through the inventory service for every item in one transaction; if any item fails, nothing is reserved (all-or-nothing) and the pharmacist sees which item failed and why.
3. Preparation and dispensing: mark PREPARING and READY, then DISPENSED. Dispensing converts reservations into DISPENSE ledger entries. Controlled drugs need a second, different pharmacist approval before dispensing, and the quantity cap applies (rule 4).
4. Expiry: scheduled job that expires old prescriptions and releases their reservations (rule 2).
5. Pickup booking: PHARMACY_ADMIN manages counters and slots. PATIENT books a slot for a READY prescription (rules 11-13) with no overbooking under concurrency. Cancel with cutoff, check-in and complete by PHARMACIST, NO_SHOW job. Use a state machine module for booking status too.
6. Stable error codes: INVALID_TRANSITION, ALLERGY_CONFLICT, INTERACTION_BLOCKED, INSUFFICIENT_STOCK, CONTROLLED_DRUG_APPROVAL_REQUIRED, SAME_APPROVER_NOT_ALLOWED, PRESCRIPTION_NOT_READY, SLOT_FULL, CANCEL_CUTOFF_PASSED, SLOT_AT_RISK.
7. Tests:
   - State machine unit tests for both workflows.
   - Integration: all-or-nothing reservation on multi-item prescriptions.
   - Integration: allergy and MAJOR interaction block, plus the override flow.
   - Integration: controlled drug needs two different approvers.
   - Integration: 50 parallel pickup bookings on a slot with capacity 10 produce exactly 10 successes.

Acceptance criteria:
- A full happy path works through the API: submit -> verify -> prepare -> ready -> book slot -> check in -> dispense, with stock and ledger correct at the end.
- Explain in the final message how all-or-nothing reservation works and why the transaction boundary matters.
```

## Phase 5: Cold-chain monitoring

```
Phase 5 goal: implement the cold-chain module that connects MongoDB temperature data to PostgreSQL stock, reservations, and notifications.

Tasks:
1. Create POST /cold-chain/readings (accepts a single reading or a batch; authenticated with a per-refrigerator API key to simulate IoT devices) and store them in MongoDB temperature_logs.
2. Implement excursion detection: a refrigerator is in excursion when readings stay outside its safe range for longer than the configured duration. Create one excursion_event per continuous excursion (idempotent, no duplicates).
3. On excursion start, in one PostgreSQL transaction (rule 16): quarantine AVAILABLE batches in that refrigerator, re-allocate active reservations from other batches via the inventory service, set affected prescriptions to NEEDS_ATTENTION and pickup bookings to AT_RISK when re-allocation fails, and create notifications for pharmacists, the admin, and affected patients. Write audit logs.
4. Endpoint for PHARMACY_ADMIN to resolve an excursion per batch with DISCARD or RELEASE (rule 17), with ledger entries and reasons. Pharmacists can re-verify NEEDS_ATTENTION prescriptions afterwards.
5. Notifications: in-app only (table + list/mark-read endpoints). Do not build email or SMS.
6. Write scripts/simulate-sensors.ts that generates realistic readings for all refrigerators every N seconds, with a flag to trigger a failure scenario for a chosen refrigerator.
7. Tests: excursion detection (unit), the cross-database flow (integration), re-allocation success and failure paths, and idempotency.

Acceptance criteria:
- Running the simulator in failure mode produces a quarantined batch, re-allocated reservations where possible, NEEDS_ATTENTION prescriptions where not, and notifications, all visible through the API.
- Explain the end-to-end data flow (MongoDB -> detection -> PostgreSQL transaction -> notifications) in the final message.
```

## Phase 6: Frontend

```
Phase 6 goal: build a clean, responsive frontend for all four roles. Prioritize clarity and usability over visual complexity. Use the frontend-design skill or best practices if available: consistent spacing, clear hierarchy, accessible forms, loading/empty/error states everywhere.

Tasks:
1. Auth pages (login, register) with a "Demo accounts" panel that fills in demo credentials.
2. Doctor area: create a prescription (patient search, drug search with form/strength, items), list own prescriptions with status.
3. Pharmacist area: a queue board of prescriptions grouped by status, a verification screen that clearly shows allergy/interaction warnings and requires an override reason when blocked, per-item stock and batch allocation preview, prepare/ready/dispense actions, and the second-approver step for controlled drugs.
4. Patient area: my prescriptions with a status timeline, book/cancel a pickup slot for READY prescriptions, notifications.
5. Pharmacy admin area: drugs and batches management, stock ledger viewer with filters, stock adjustment form, pickup slot management, refrigerators with latest temperature, excursions list and resolve screen.
6. Use TanStack Query, route guards by role, a typed API client, and form validation that mirrors backend rules (but never replaces them). Map API error codes to friendly messages, never show raw codes.
7. Responsive for mobile, dark mode, basic accessibility (labels, focus states, contrast).

Acceptance criteria:
- A full demo flow works in the browser: doctor prescribes -> pharmacist verifies -> prepares -> ready -> patient books pickup -> pharmacist dispenses -> stock decrements.
- Running the simulator in failure mode shows NEEDS_ATTENTION prescriptions and notifications in the UI.
```

## Phase 7: Analytics, polish, and deployment

```
Phase 7 goal: make the project look and run like a finished product.

Tasks:
1. Admin dashboard with Recharts: average and 90th percentile waiting time per day against the targets (rule 14), prescriptions per status, top dispensed drugs, stock-out and low-stock list, near-expiry batches with estimated value at risk, pickup slot utilization and no-show rate, controlled-drug movement summary, and a refrigerator temperature timeline with the safe range highlighted and excursions marked. Back it with efficient SQL aggregations and one MongoDB aggregation pipeline.
2. Add Swagger examples and docs/api.md with example requests (or a Bruno/Postman collection).
3. Performance and safety pass: check indexes against the real queries (include one EXPLAIN ANALYZE example in docs), pagination everywhere it is missing, CORS, rate limits, and input validation review.
4. Deployment: production configuration, multi-stage Dockerfile for the API, deployment instructions for the free-tier targets in AGENTS.md. Seed the demo environment.
5. Finalize README: problem statement, screenshots or GIF placeholders (tell me exactly which screenshots to capture), architecture diagram (Mermaid), ERD, feature list, local setup in 5 steps or fewer, live demo link placeholder, demo accounts, design decisions, limitations, future work, and the educational-use disclaimer.
6. Write docs/interview-notes.md: 12 likely interview questions about this project with concise answers (overselling prevention, FEFO, ledger invariant, state machines, polyglot persistence, RBAC and facility scoping, controlled-drug dual approval, indexing, trade-offs and what you would improve).

Acceptance criteria:
- A fresh clone runs locally with `docker compose up` plus seed in under 5 minutes.
- CI is green and the README checklist is fully ticked.
- List anything unfinished or any shortcut taken, honestly.
```

---

# PART 3: HELPER PROMPTS (use anytime)

**Code review before committing**

```
Review the changes from the last phase as a strict senior reviewer. Check: business rules from AGENTS.md actually enforced in the backend, race conditions, stock changes happening outside the inventory service, missing validation, missing tests, security issues (authz, injection, data leaks), and unclear code. List problems by severity, then fix the critical and high ones.
```

**When something breaks**

```
Do not guess. Reproduce the problem first, show me the exact error, explain the root cause in plain language, then fix it with the smallest change and add a regression test.
```

**Make sure I understand it**

```
Explain what you built in this phase as if I must present it to an interviewer tomorrow. Cover: the problem it solves, the design decision with trade-offs, one thing that could go wrong, and three questions an interviewer might ask with short answers.
```
