# ADR 0006: Cross-Database Cold-Chain Excursion Coordination Without Two-Phase Commit

- **Status:** Accepted
- **Date:** 2026-12-07
- **Deciders:** FlowFarmaa Engineering

## Context

Cold-chain monitoring spans two databases with fundamentally different workloads:

1. **MongoDB (`temperature_logs`, `excursion_events`, `audit_logs`):** high-volume append-only sensor time series and incident documents.
2. **PostgreSQL (`refrigerators`, `batches`, `reservations`, `stock_ledger`, `prescriptions`, `pickup_bookings`, `notifications`):** strongly consistent ACID inventory and prescription workflow state.

We cannot wrap MongoDB and PostgreSQL in a distributed Two-Phase Commit (2PC) transaction on managed free-tier clouds (Supabase/Neon + MongoDB Atlas). However, when a refrigerator stays out of `[minTempCelsius, maxTempCelsius]` longer than `maxExcursionMinutes` (default `30`), we still need deterministic idempotency and all-or-nothing transactional integrity across all inventory and clinical tables.

## Decision

1. **MongoDB-first excursion claim guarded by a partial unique index:**
   - `ExcursionEventSchema` defines `{ refrigeratorId: 1 }` with `{ unique: true, partialFilterExpression: { status: 'ACTIVE' } }`.
   - When `evaluateExcursionWindow()` returns `shouldTrigger: true`, `ColdChainService` inserts the `ACTIVE` `ExcursionEvent` in MongoDB first to claim a unique `excursionEventId` (`_id.toString()`).
   - If concurrent sensor payloads race across the threshold, MongoDB rejects the second insert with `E11000`, which is caught gracefully as a no-op rather than triggering duplicate quarantine.
2. **Compensating cleanup if PostgreSQL fails:**
   - If the subsequent PostgreSQL `$transaction` fails and rolls back, `ColdChainService` deletes the uncommitted `ExcursionEvent` document so MongoDB is never left with an orphaned `ACTIVE` incident whose batches were never quarantined.
3. **Single PostgreSQL transaction using existing `InventoryService` primitives:**
   - Inside `prisma.$transaction`, `InventoryService.quarantineBatchesInRefrigerator(tx, refrigeratorId)` locks and marks all `AVAILABLE` batches in that fridge `QUARANTINED`.
   - Affected `ACTIVE` reservations are grouped by prescription, released with `excursionEventId` stamped on `stock_ledger`, and immediately retried via FEFO `InventoryService.reserve(...)` (which naturally skips `QUARANTINED` batches).
   - Re-allocation is **all-or-nothing per prescription**: if any compromised item cannot be re-allocated, any partial replacement reservations and remaining active reservations for that prescription are released before transitioning the prescription to `NEEDS_ATTENTION`, flagging `CONFIRMED`/`CHECKED_IN` pickup bookings with `isAtRisk = true`, and writing per-user in-app `notifications` in the same transaction.
4. **Per-user in-app notification rows:**
   - Notifications create one row per recipient `userId` (`PHARMACIST`, `PHARMACY_ADMIN`, and affected `PATIENT`) rather than shared role-level rows so each user tracks independent `isRead` / `readAt` state.

## Consequences

- **Positive:** Zero distributed 2PC complexity, full row-level concurrency safety via `FOR UPDATE`, complete `stock_ledger` balance invariant preserved through every cold-chain release/re-allocation/discard, and simple interview explainability.
- **Trade-off:** If a process crashes strictly after MongoDB `ExcursionEvent` creation and PostgreSQL commit but before updating `quarantinedBatchIds` back onto the `ExcursionEvent`, summary counts on the `ExcursionEvent` could lag PostgreSQL; mitigated in production via an outbox/reconciliation worker if needed.
