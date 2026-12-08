# FlowFarmaa Hospital Outpatient Pharmacy & Cold-Chain System

![NestJS](https://img.shields.io/badge/NestJS-11-E0234E?logo=nestjs&logoColor=white)
![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-7-47A248?logo=mongodb&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)

> [!CAUTION]
> **Educational Portfolio Project Disclaimer**
> FlowFarmaa is an educational portfolio project built to demonstrate full-stack backend concurrency control, polyglot persistence, workflow state machines, and role-based React UI engineering. **All patients, drugs, stock batches, allergy records, drug-drug interaction rules, and sensor readings are 100% fictional seed data.** This software must **NOT** be used for real medical, clinical, or pharmacy dispensing decisions.

## Live Demo

**[Try it live → fiyoraa.github.io/FlowFarmaa](https://fiyoraa.github.io/FlowFarmaa/)**

The hosted demo runs in **Interactive Static Sandbox Mode**, so no backend is needed. Pick any of the 9 demo accounts on the login page and explore every role. Use the one-click **"Simulate Fridge A1 Excursion"** control to see the cold-chain reaction. Details: [docs/deployment.md](docs/deployment.md) and [ADR 0007](docs/decisions/0007-github-pages-static-demo-sandbox.md).

## Highlights

- **No overselling under concurrency:** FEFO batch reservation using `SELECT ... FOR UPDATE` and an append-only stock ledger.
- **Workflow state machines** for prescriptions and pickup bookings, with all-or-nothing verification.
- **Polyglot persistence:** PostgreSQL for transactions, MongoDB for sensor telemetry and audit logs.
- **Cross-database reaction:** a refrigerator excursion quarantines batches and re-allocates active reservations automatically.
- **Four role-based UIs** (Doctor, Pharmacist, Patient, Pharmacy Admin) with controlled-drug dual approval.

## Problem Statement

Hospital outpatient pharmacies juggle strict safety, inventory, and service-time constraints simultaneously: doctors submit e-prescriptions while patients wait, pharmacists must verify allergies/interactions and reserve non-expired lots without overselling under concurrent load, patients queue unpredictably at pickup counters, and cold-chain refrigerators storing insulin or biologics risk silent spoilage if temperature excursions are not caught and reacted to immediately across active prescriptions.

**FlowFarmaa** solves this end-to-end with an ACID PostgreSQL inventory ledger (`SELECT ... FOR UPDATE` + FEFO allocation), MongoDB time-series telemetry (`temperature_logs`, `excursion_events`, `audit_logs`), a cross-database excursion reaction engine, and role-based React interfaces for **Doctors**, **Pharmacists**, **Patients**, and **Pharmacy Admins**.

## Architecture Diagram

```mermaid
flowchart LR
  Web["React 18 + Vite + Tailwind\nTanStack Query + Recharts\n(apps/web)"] -->|REST + JWT Bearer| API["NestJS REST API\n(apps/api)"]
  Sensors["IoT Cold-Chain Sensors\n(scripts/simulate-sensors.ts)"] -->|x-sensor-key| API
  API -->|Prisma + FOR UPDATE\nACID Inventory, Rx, Pickup, Notifications| PG[(PostgreSQL 16)]
  API -->|Mongoose + Aggregation\nTemp Logs, Excursions, Audit| Mongo[(MongoDB 7)]
```

## Database ERD and Domain Documentation

- [Entity Relationship Diagram (`docs/erd.md`)](docs/erd.md)
- [Workflows and State Diagrams (`docs/workflows.md`)](docs/workflows.md)
- [Business Rules (`docs/business-rules.md`)](docs/business-rules.md)
- [Data Dictionary (`docs/data-dictionary.md`)](docs/data-dictionary.md)
- [API Reference and Examples (`docs/api.md`)](docs/api.md)
- [Performance Indexes, EXPLAIN ANALYZE, and Security (`docs/performance-and-security.md`)](docs/performance-and-security.md)
- [Interview Notes (`docs/interview-notes.md`)](docs/interview-notes.md)

## Features by Role

| Role                 | Capabilities                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **`DOCTOR`**         | Search outpatient directory with allergy visibility, search formulary (`Controlled` and `Cold chain` flags), submit multi-item/compounded e-prescriptions, cancel active orders.                                                                                                                                                                                                                                                                         |
| **`PHARMACIST`**     | Depot-scoped status queue board (`NEEDS_ATTENTION` alert highlight), clinical safety verification (allergy conflicts, `MAJOR`/`MODERATE` drug interactions with audited override, projected FEFO batch split), `prepare`, `ready`, and `dispense` transitions, second-pharmacist controlled-drug approval, counter pickup check-in and completion.                                                                                                       |
| **`PATIENT`**        | Register via MRN + DOB, track 5-step prescription timeline, book/cancel pickup slots for `READY` prescriptions without overbooking, view `AT_RISK` and `NEEDS_ATTENTION` in-app alerts.                                                                                                                                                                                                                                                                  |
| **`PHARMACY_ADMIN`** | Everything a pharmacist can do plus Recharts analytics dashboard (average and P90 waiting times against 30 and 60 min targets, stock alerts, near-expiry value at risk, pickup use and no-show rate, controlled ledger summary, cold chain timeline), drug formulary CRUD, batch receive/stock opname/discard, append-only ledger explorer, counter and slot management, refrigerator provisioning and excursion batch resolution (`DISCARD`/`RELEASE`). |

## Tech Stack

- **Backend:** TypeScript (`strict: true`), Node.js 20+, NestJS 11, Prisma ORM 6, PostgreSQL 16, Mongoose 8, MongoDB 7, Zod and `class-validator`, Swagger/OpenAPI
- **Frontend:** React 18, Vite 6, Tailwind CSS (dark mode), React Router 6, TanStack Query 5, Recharts 2
- **Testing and tooling:** Vitest, Supertest, React Testing Library, ESLint, Prettier, Docker Compose, GitHub Actions CI + GitHub Pages CD

## Local Setup (≤ 5 Steps)

### Option A: One-Command Docker Compose

1. Ensure Docker Desktop is running.
2. Start PostgreSQL, MongoDB, automatic database migration/seeding (`db-init`), NestJS API, and React web UI:
   ```bash
   docker compose up --build
   ```
3. Open `http://localhost:5173` (Web UI), `http://localhost:3000/api/docs` (Swagger), and `http://localhost:3000/health` (DB readiness).
4. Optional: simulate a `FRIDGE-A1` cold chain failure against the running API:
   ```bash
   npm run simulate:sensors -- --fail FRIDGE-A1
   ```

### Option B: Local Node.js + Local/Cloud Databases

1. Copy `.env` templates: `apps/api/.env.example` → `apps/api/.env` and `apps/web/.env.example` → `apps/web/.env`.
2. Set `DATABASE_URL` (PostgreSQL) and `MONGODB_URI` (`mongodb://127.0.0.1:27017/flowfarmaa`) in `apps/api/.env`.
3. Install dependencies, migrate, and seed fictional data:
   ```bash
   npm install
   npm run db:migrate
   npm run db:seed
   ```
4. Start both workspaces:
   ```bash
   npm run dev
   ```
5. Open `http://localhost:5173` and click any preset in the Demo Accounts panel.

## Demo Accounts (Fictional / Educational Only)

All seeded demo accounts use password **`DemoPass123!`**:

| Role             | Email                                | Facility Scope                       |
| ---------------- | ------------------------------------ | ------------------------------------ |
| `PHARMACY_ADMIN` | `admin.depota@flowfarmaa.test`       | Depot A (`DEPOT-A`)                  |
| `PHARMACY_ADMIN` | `admin.depotb@flowfarmaa.test`       | Depot B (`DEPOT-B`)                  |
| `PHARMACIST`     | `pharmacist1.depota@flowfarmaa.test` | Depot A (`DEPOT-A`)                  |
| `PHARMACIST`     | `pharmacist2.depota@flowfarmaa.test` | Depot A (`DEPOT-A`, second approver) |
| `PHARMACIST`     | `pharmacist1.depotb@flowfarmaa.test` | Depot B (`DEPOT-B`)                  |
| `DOCTOR`         | `doctor.andi@flowfarmaa.test`        | Hospital-wide                        |
| `DOCTOR`         | `doctor.siti@flowfarmaa.test`        | Hospital-wide                        |
| `PATIENT`        | `patient.budi@flowfarmaa.test`       | `MRN-2026-0001`                      |
| `PATIENT`        | `patient.nadia@flowfarmaa.test`      | `MRN-2026-0002`                      |

Unlinked sample patient records for self-registration testing: `MRN-2026-0003` (DOB `1991-01-15`), `MRN-2026-0004` (`1979-07-30`).
Demo refrigerator sensor API keys (`x-sensor-key`): `FRIDGE-A1` = `ff_sensor_depota_01_demo`, `FRIDGE-A2` = `ff_sensor_depota_02_demo`.

## Architecture Decision Records (ADRs)

- [ADR 0001: Monorepo and Tooling](docs/decisions/0001-monorepo-and-tooling.md)
- [ADR 0002: Polyglot Persistence (PostgreSQL + MongoDB)](docs/decisions/0002-polyglot-persistence-postgres-mongodb.md)
- [ADR 0003: JWT and Refresh Token Rotation Strategy](docs/decisions/0003-jwt-and-refresh-token-strategy.md)
- [ADR 0004: Append-Only Stock Ledger and FEFO Locking](docs/decisions/0004-inventory-ledger-and-fefo-locking.md)
- [ADR 0005: All-or-Nothing Verification and Atomic Slot Capacity](docs/decisions/0005-all-or-nothing-verification-and-slot-capacity.md)
- [ADR 0006: Cross-Database Cold-Chain Excursion Coordination](docs/decisions/0006-cold-chain-cross-db-excursion-coordination.md)
- [ADR 0007: GitHub Pages Static Deployment and In-Browser Demo](docs/decisions/0007-github-pages-static-demo-sandbox.md)

## Known Limitations and Future Work

- **Static `github.io` preview mode:** When deployed without a hosted API, `apps/web` runs entirely in the browser with a stored demo state, so visitors can explore every role without a backend. Multi-user PostgreSQL concurrency is exercised in CI against live Postgres and MongoDB.
- **Indonesian hospital SLA citation check:** Default targets (`30` min non-compounded, `60` min compounded) follow commonly cited hospital pharmacy minimum service standard benchmarks in Indonesia (Permenkes/SPM); verify the latest official regulation before citing formally.
- **Future production hardening:** Dedicated worker process (BullMQ/Redis) for scheduled expiry/no-show jobs, transactional outbox for cross-database event replay, and WebSocket push instead of 15s polling.

## Project Progress Checklist

- [x] **Phase 0:** Repository setup, monorepo tooling, Docker Compose, CI, and `/health` endpoint
- [x] **Phase 1:** Database schema (Prisma + Mongoose), migrations, architecture docs, and fictional seed data
- [x] **Phase 2:** Authentication, JWT rotation, RBAC, and facility scoping
- [x] **Phase 3:** Inventory engine, append-only stock ledger, and concurrency-safe FEFO reservations
- [x] **Phase 4:** Prescription workflow, safety checks, controlled-drug dual approval, and pickup slot booking
- [x] **Phase 5:** Cold-chain monitoring, excursion detection, cross-DB batch quarantine/re-allocation, and sensor simulator
- [x] **Phase 6:** Role-based React frontend across all 4 workflows
- [x] **Phase 7:** Admin analytics dashboard, performance/security review, GitHub Pages (`github.io`) readiness, and interview notes
