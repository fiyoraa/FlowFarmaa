# AGENTS.md — FlowFarmaa Master Brief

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

- Before any UI or copy change, read DESIGN.md and follow it. If a rule here conflicts with a quick fix, the rule wins. Implementation tokens and component rules live in `docs/design-system.md`.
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
