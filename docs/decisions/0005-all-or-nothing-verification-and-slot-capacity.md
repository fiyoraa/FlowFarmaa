# ADR 0005: All-or-Nothing Prescription Verification & Atomic Pickup Slot Capacity

- **Status:** Accepted
- **Date:** 2026-12-07

## Context

Phase 4 introduces two multi-step workflows that operate on scarce shared resources:

1. **Multi-Item Prescription Verification:** A prescription may include several drugs. If Item 1 has sufficient stock but Item 2 does not (or if an allergy/interaction check fails), partial stock reservations must never be left behind.
2. **Pickup Slot Booking:** Dozens of patients with `READY` prescriptions may try to book the same finite-capacity pharmacy counter window simultaneously.

## Decisions

1. **All-or-Nothing Verification Transaction Boundary:**
   - `PrescriptionsService.verify()` first evaluates all clinical safety checks (controlled-drug quantity caps, patient allergies, and drug-drug interactions) before locking any inventory rows.
   - It then opens a single `prisma.$transaction(async (tx) => ...)` and passes that shared `tx` to `InventoryService.reserve(..., tx)` for every item, sorted deterministically by `drugId ASC`.
   - If the last item fails with `INSUFFICIENT_STOCK`, PostgreSQL rolls back the entire transaction—automatically reverting all earlier `batches.quantity_reserved` increments, `reservations` inserts, `stock_ledger` entries, and the prescription status change.

2. **Dedicated Unit-Tested State Machines:**
   - Both `prescription-state-machine.ts` and `pickup-booking-state-machine.ts` isolate allowed transitions from controller/service plumbing and throw a stable `INVALID_TRANSITION` error code when violated.

3. **Atomic Conditional Increment + Partial Unique Index for Pickup Booking:**
   - `PickupService.createBooking()` uses a single atomic SQL update inside a transaction:
     `UPDATE pickup_slots SET booked = booked + 1 WHERE id = $1 AND is_active = true AND booked < capacity`.
   - PostgreSQL takes a row lock on that slot during the `UPDATE`, ensuring 50 concurrent requests on capacity `10` produce exactly `10` successes and `40` `SLOT_FULL` errors.
   - A PostgreSQL partial unique index (`WHERE status IN ('CONFIRMED', 'CHECKED_IN')`) guarantees at most one active booking per prescription while permitting re-booking after `CANCELLED` or `NO_SHOW`.

## Consequences

- Prescriptions are never stuck in a half-reserved state on partial stockouts.
- Pickup slot counters cannot be overbooked regardless of request concurrency.
