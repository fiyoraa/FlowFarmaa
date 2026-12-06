# ADR 0004: Inventory Ledger Invariant & Concurrency-Safe FEFO Locking

- **Status:** Accepted
- **Date:** 2026-12-07

## Context

Hospital outpatient dispensing must never oversell physical batch stock under concurrent prescription verifications, must allocate earliest-expiring eligible stock first (FEFO with minimum remaining shelf life), and must maintain a complete audit trail of every stock change.

## Decisions

1. **Single Stock Mutation Owner (`InventoryService`):**
   - `InventoryService` is the sole service permitted to update `batches.quantity_on_hand` or `batches.quantity_reserved`.
   - Every mutation (`RECEIVE`, `RESERVE`, `RELEASE`, `DISPENSE`, `ADJUST`, `DISCARD`) runs inside a PostgreSQL transaction and inserts an append-only `stock_ledger` entry (`on_hand_delta`, `reserved_delta`, `balance_on_hand_after`, `balance_reserved_after`) in the exact same transaction.
   - As an invariant, `SUM(on_hand_delta) = quantity_on_hand` and `SUM(reserved_delta) = quantity_reserved` for every batch at all times.

2. **Pessimistic Row-Level Locking (`SELECT ... FOR UPDATE`) with Deterministic FEFO Lock Order:**
   - When reserving stock, `InventoryService.reserve()` executes a single `SELECT ... FROM batches WHERE ... ORDER BY expiry_date ASC, id ASC FOR UPDATE` inside a PostgreSQL transaction.
   - Because every competing transaction acquires row locks in the same deterministic order (`expiry_date ASC, id ASC`), concurrent transactions serialize cleanly without deadlocks and always observe committed balances before deciding whether `available >= requested`.
   - Each batch allocation also performs a conditional `updateMany` guard (`status = 'AVAILABLE' AND quantity_reserved = expected`) backed by PostgreSQL `CHECK` constraints (`quantity_reserved >= 0`, `quantity_reserved <= quantity_on_hand`) as defense in depth.

3. **Composable Transaction Boundary (`tx?: Prisma.TransactionClient`):**
   - Core methods (`reserve`, `releaseReservation`, `dispenseReservation`, `receiveStock`, `adjustBatchStock`, `discardBatch`) accept an optional outer `Prisma.TransactionClient` so Phase 4 (all-or-nothing multi-item prescription verification) and Phase 5 (atomic cold-chain quarantine + re-allocation) compose cleanly without nested transactions.

## Consequences

- Zero overselling under concurrent verifications (30 parallel requests of 5 units against stock 100 reliably yield 20 successes and 10 `INSUFFICIENT_STOCK` rejections).
- Any balance discrepancy can be traced back to the exact actor, prescription, reservation, or excursion event via `stock_ledger`.
