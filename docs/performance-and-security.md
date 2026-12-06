# Performance & Security Review

## 1. Query Indexing Strategy

### PostgreSQL (`apps/api/prisma/schema.prisma`)

| Query Workload                                        | Table & Composite Index                                            | Why It Matters                                                                                                                 |
| ----------------------------------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| FEFO stock locking & reservation                      | `batches(pharmacy_id, drug_id, status, expiry_date)`               | Locates eligible `AVAILABLE` non-expired lots ordered by `expiry_date ASC` without scanning depleted or other depots' batches. |
| Append-only ledger reconciliation                     | `stock_ledger(batch_id, created_at)`                               | Fast chronological audit & invariant sum checks per batch.                                                                     |
| Analytics top dispensed & controlled summary          | `stock_ledger(pharmacy_id, movement_type, created_at)`             | Filters `DISPENSE` movements within the requested day window inside one depot using index range scan.                          |
| Pharmacy work queue                                   | `prescriptions(pharmacy_id, status, submitted_at)`                 | Powers queue columns sorted by submission age without full table sort.                                                         |
| Analytics waiting-time SLA (`AVG`, `PERCENTILE_CONT`) | `prescriptions(pharmacy_id, status, dispensed_at)`                 | Covers `WHERE pharmacy_id = $1 AND status = 'DISPENSED' AND dispensed_at >= $2` directly.                                      |
| Single active pickup booking invariant                | `pickup_bookings_one_active_per_prescription_idx` (partial unique) | Enforces at most one `CONFIRMED`/`CHECKED_IN` booking per prescription even under parallel requests.                           |
| Cold-chain batch quarantine                           | `batches(refrigerator_id, status)`                                 | Locks only `AVAILABLE` lots inside the failing refrigerator.                                                                   |

### MongoDB (`apps/api/src/database/schemas/`)

| Collection         | Index                                                       | Purpose                                                                                                        |
| ------------------ | ----------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `temperature_logs` | `{ refrigeratorId: 1, recordedAt: -1 }`                     | Powers recent readings lookup on ingest and `$match` stage of `/analytics/dashboard` `$dateToString` pipeline. |
| `temperature_logs` | TTL `expireAfterSeconds: 7776000` (90 days)                 | Bounds high-volume sensor growth automatically.                                                                |
| `excursion_events` | `{ refrigeratorId: 1 }` unique partial (`status: 'ACTIVE'`) | Guarantees at most one active incident per fridge under concurrent sensor posts.                               |
| `audit_logs`       | `{ pharmacyId: 1, createdAt: -1 }`                          | Supports per-depot compliance queries.                                                                         |

## 2. Sample PostgreSQL `EXPLAIN (ANALYZE, BUFFERS)` Plan

Expected execution plan for FEFO row locking during prescription verification:

```sql
EXPLAIN (ANALYZE, BUFFERS)
SELECT id, expiry_date, quantity_on_hand, quantity_reserved
FROM batches
WHERE pharmacy_id = '00000000-0000-4000-0001-000000000001'
  AND drug_id     = '00000000-0000-4000-0004-000000000004'
  AND status      = 'AVAILABLE'::"BatchStatus"
  AND expiry_date >= CURRENT_DATE + INTERVAL '30 days'
  AND (quantity_on_hand - quantity_reserved) > 0
ORDER BY expiry_date ASC, id ASC
FOR UPDATE;
```

Representative plan with composite index `batches_pharmacy_id_drug_id_status_expiry_date_idx`:

```text
LockRows  (cost=0.14..8.21 rows=2 width=28) (actual time=0.042..0.045 rows=2 loops=1)
  Buffers: shared hit=4
  ->  Sort  (cost=0.14..0.15 rows=2 width=28) (actual time=0.036..0.037 rows=2 loops=1)
        Sort Key: expiry_date, id
        ->  Index Scan using batches_pharmacy_id_drug_id_status_expiry_date_idx on batches
              Index Cond: (pharmacy_id = '...' AND drug_id = '...' AND status = 'AVAILABLE' AND expiry_date >= ...)
              Filter: ((quantity_on_hand - quantity_reserved) > 0)
```

Notice the `Index Scan` avoids scanning quarantined/expired/other-pharmacy batches and locks only the 2 matching candidate rows in deterministic FEFO order (`expiry_date ASC, id ASC`), preventing deadlocks under concurrency.

## 3. Security & Input Validation Checklist

- **DTO validation everywhere:** `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true, transformOptions: { enableImplicitConversion: false } })` strips/rejects unexpected fields globally in `apps/api/src/app.setup.ts`.
- **RBAC + Facility Scoping:** Global `JwtAuthGuard` + `RolesGuard` paired with `AccessPolicyService.assertPharmacyScope(...)` enforces tenant isolation (`DEPOT-A` staff receive `403 CROSS_PHARMACY_FORBIDDEN` on `DEPOT-B` resources).
- **Rate Limiting & Headers:** Global `ThrottlerGuard` (120 req/min default; tighter `10 req/min` on `/auth/login`, `/auth/register`, `/auth/refresh`) plus `helmet` security headers and strict `CORS_ORIGIN` whitelist.
- **No Sensitive Data Leaks:** Password hashes, refresh token hashes, and `sensorApiKeyHash` are excluded from response DTOs and sanitized before writing MongoDB `audit_logs`.
- **Pagination Everywhere:** List endpoints (`/drugs`, `/patients`, `/prescriptions`, `/inventory/batches`, `/inventory/ledger`, `/pickup/bookings`, `/cold-chain/excursions`, `/notifications`) enforce bounded `page` & `limit` (`max: 100`, sensor logs capped `max: 500`).
