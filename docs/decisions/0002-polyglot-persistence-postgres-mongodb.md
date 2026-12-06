# ADR 0002: Polyglot Persistence — PostgreSQL vs. MongoDB

- **Status:** Accepted
- **Date:** 2026-12-07

## Context

FlowFarmaa manages two very different categories of data:

1. Transactional clinical and operational state (users, drugs, batch stock balances, append-only stock ledger, prescriptions, FEFO reservations, and capacity-bounded pickup slot bookings).
2. High-volume append-only IoT temperature telemetry, cold-chain excursion records, and cross-entity audit logs (`before`/`after` snapshots).

## Decisions

1. **PostgreSQL (via Prisma) is the Source of Truth for Core Transactional State:**
   - Inventory reservations, stock ledger invariants, controlled-drug dual approval, and pickup slot capacity require strict ACID transactions, foreign keys, `CHECK` constraints, and row-level locking (`SELECT ... FOR UPDATE` or atomic conditional `UPDATE`) to eliminate overselling and overbooking under concurrency.
2. **MongoDB (via Mongoose) Stores Telemetry, Excursions, and Audit Logs:**
   - `temperature_logs`: High-frequency, append-only IoT readings from pharmacy refrigerators. Storing them in MongoDB avoids write contention on the relational inventory tables and enables a native 90-day TTL index (`expireAfterSeconds: 7776000`) to bound storage automatically.
   - `excursion_events`: Captures variable-length lists of affected batches, prescriptions, and per-batch resolution decisions alongside temperature bounds.
   - `audit_logs`: Stores heterogeneous `before` and `after` JSON payloads (`Schema.Types.Mixed`) across all domain entities (auth events, overrides, prescriptions, stock adjustments, excursions) without altering relational schemas or creating sparse columns.
3. **Standard Collection + Compound & TTL Indexes over MongoDB Time-Series Collections:**
   - We use a standard `temperature_logs` collection indexed on `{ refrigeratorId: 1, recordedAt: -1 }` and `{ recordedAt: 1 }` (TTL) rather than a MongoDB native `timeseries` collection so inserts, ad-hoc queries, and TTL work identically across local standalone MongoDB, Docker `mongo:7`, and MongoDB Atlas Free Tier.
4. **Cross-Database Coordination:**
   - MongoDB documents reference PostgreSQL records by their immutable UUID strings (`refrigeratorId`, `pharmacyId`, `actorUserId`, `quarantinedBatchIds`) rather than cross-DB foreign keys.
   - Conversely, PostgreSQL `stock_ledger.excursion_event_id` stores the MongoDB `excursion_events._id` string when a quarantine/discard movement originates from an excursion.

## Consequences

- Operational integrity (`quantity_reserved <= quantity_on_hand`, `booked <= capacity`) is guaranteed at the PostgreSQL database engine level.
- High-volume sensor streams and flexible audit histories scale independently in MongoDB without bloating relational backups or lock contention.
- Cross-database cold-chain workflows must be idempotent (enforced in Phase 5) because PostgreSQL and MongoDB do not share a two-phase commit coordinator.
