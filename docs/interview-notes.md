# FlowFarmaa Interview Preparation Notes (12 Likely Questions)

Use this guide when defending design and engineering decisions in technical interviews.

---

### 1. How do you prevent overselling stock when multiple pharmacists verify prescriptions simultaneously?

Every reservation runs inside `prisma.$transaction` in `InventoryService.reserve()`. First we lock candidate `AVAILABLE` batches using `SELECT ... FOR UPDATE ORDER BY expiry_date ASC, id ASC`. Because row locks are always acquired in ascending `(expiry_date, id)` order, concurrent transactions serialize safely without deadlocks. Our concurrency test verifies 30 parallel verifications requesting 5 units against 100 units produce **exactly 20 successes and 10 `INSUFFICIENT_STOCK` errors**.

### 2. How does FEFO (First-Expiring, First-Out) work with minimum remaining shelf life?

When reserving stock, `InventoryService.reserve()` filters batches where `status = 'AVAILABLE'`, `expiry_date >= today + minRemainingShelfLifeDays` (default 30 days), and `quantity_on_hand - quantity_reserved > 0`, sorted `expiry_date ASC`. A single prescription item can automatically split across multiple batches if the earliest batch lacks full quantity.

### 3. What guarantees your stock quantities stay accurate over time?

No code outside `InventoryService` is permitted to mutate `quantity_on_hand`, `quantity_reserved`, or insert `stock_ledger`. Every mutation updates the batch balance and inserts an append-only `StockLedger` entry (`RECEIVE | RESERVE | RELEASE | DISPENSE | ADJUST | DISCARD`) **in the same PostgreSQL transaction**, maintaining the invariant `SUM(onHandDelta) == quantity_on_hand` and `SUM(reservedDelta) == quantity_reserved`.

### 4. Why enforce prescription and pickup status transitions in a state machine?

Controller or UI checks alone can be bypassed by direct API calls or stale tabs. `prescription-state-machine.ts` and `pickup-booking-state-machine.ts` enforce allowed transitions cleanly (`SUBMITTED -> VERIFIED -> PREPARING -> READY -> DISPENSED`, with `NEEDS_ATTENTION` recovery back to `VERIFIED`), rejecting invalid jumps with `409 INVALID_TRANSITION` and recording every change in `prescription_status_history` and MongoDB `audit_logs`.

### 5. Why use both PostgreSQL and MongoDB instead of one database?

Relational ACID constraints (`batches`, `reservations`, `stock_ledger`, foreign keys, row locks, unique active booking index) require PostgreSQL. High-volume append-only IoT temperature readings (`90-day TTL`), flexible incident resolution payloads (`excursion_events`), and schema-flexible audit diffs (`audit_logs`) fit MongoDB naturally without bloating relational tables.

### 6. How do you coordinate cold-chain excursions across MongoDB and PostgreSQL without Two-Phase Commit (2PC)?

Distributed 2PC does not work cleanly across managed serverless Postgres + MongoDB Atlas. Instead, we claim the incident in MongoDB first using a partial unique index `{ refrigeratorId: 1 }` where `status: 'ACTIVE'` (concurrent sensor bursts get `E11000` and become idempotent no-ops), then execute quarantine + FEFO re-allocation + `NEEDS_ATTENTION`/`isAtRisk` + notifications inside **one PostgreSQL transaction**, compensating by deleting the MongoDB claim if PostgreSQL rolls back (see [ADR 0006](decisions/0006-cold-chain-cross-db-excursion-coordination.md)).

### 7. Why is prescription verification and cold-chain re-allocation "all-or-nothing" per prescription?

If a prescription has 2 medications and the second drug fails safety or stock availability (or fails backup re-allocation during a refrigerator excursion), reserving only the first medication would lock scarce stock on an unfulfillable order. Rolling back or releasing partial reservations keeps inventory headroom free for other patients.

### 8. How are RBAC and multi-depot (facility) scoping enforced?

Global `JwtAuthGuard` and `RolesGuard` verify role permissions first, then `AccessPolicyService.assertPharmacyScope()` enforces that `PHARMACIST` and `PHARMACY_ADMIN` accounts can only view or mutate prescriptions, batches, refrigerators, and analytics belonging to their assigned `pharmacyId` (`DEPOT-A` vs `DEPOT-B`). Doctors are hospital-wide and patients are scoped to their own `patientId`.

### 9. How do you enforce the controlled-drug dual-approver rule?

Drugs flagged `isControlled = true` have a per-prescription quantity cap (`maxControlledQuantity`). During dispensing from `READY`, `PrescriptionsService.approveControlled()` requires `controlledApprovedById` to be set by a **different** pharmacist (`actor.sub !== rx.verifiedById`), blocking self-approval with `409 SAME_APPROVER_NOT_ALLOWED`.

### 10. How did you implement JWT refresh tokens securely?

Access tokens are short-lived (15 min) signed HS256 JWTs, while refresh tokens are cryptographically random tokens stored **hashed (SHA-256)** in PostgreSQL `refresh_tokens`. Every `POST /auth/refresh` rotates the token and revokes the previous one (`replacedByTokenHash`); token reuse revokes the user's active chain (see [ADR 0003](decisions/0003-jwt-and-refresh-token-strategy.md)).

### 11. How is the Admin Analytics Dashboard optimized across SQL and MongoDB?

Waiting times (`AVG` and `PERCENTILE_CONT(0.9)`), top dispensed SKUs, and controlled ledger summaries execute as grouped SQL aggregations backed by composite indexes (`prescriptions(pharmacy_id, status, dispensed_at)` and `stock_ledger(pharmacy_id, movement_type, created_at)`). Meanwhile, the refrigerator timeline runs a **MongoDB aggregation pipeline** (`$match` → `$group` by hour via `$dateToString` → `$round` → `$sort`), keeping raw sensor granularity out of PostgreSQL.

### 12. What trade-offs or limitations exist in this portfolio version, and what would you improve for production?

1. **Static GitHub Pages sandbox vs live API:** On `github.io` without `VITE_API_URL`, frontend runs a client-side sandbox (`ADR 0007`) rather than live multi-user concurrency.
2. **In-process cron schedulers:** `@nestjs/schedule` expires prescriptions, releases stale `READY` holds, and marks `NO_SHOW` bookings inside the API process; in horizontal scaling, I would extract those jobs to a dedicated worker queue (BullMQ/Redis) or PostgreSQL advisory-locked cron runner.
3. **Outbox for cross-DB events:** For ultra-strict reliability between MongoDB and PostgreSQL updates, I would add a PostgreSQL transactional outbox pattern.
