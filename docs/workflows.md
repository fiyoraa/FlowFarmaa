# FlowFarmaa Core Workflows

## 1. Prescription State Machine

```mermaid
stateDiagram-v2
    [*] --> SUBMITTED : Doctor submits e-prescription
    SUBMITTED --> VERIFIED : Pharmacist verifies and reserves FEFO stock
    SUBMITTED --> REJECTED : Pharmacist rejects
    SUBMITTED --> CANCELLED : Doctor cancels
    SUBMITTED --> EXPIRED : Validity window elapsed

    VERIFIED --> PREPARING : Pharmacist starts preparation
    VERIFIED --> NEEDS_ATTENTION : Cold-chain or stock issue
    VERIFIED --> EXPIRED : Validity window elapsed
    VERIFIED --> CANCELLED : Doctor cancels

    PREPARING --> READY : Pharmacist marks ready
    PREPARING --> NEEDS_ATTENTION : Cold-chain or stock issue
    PREPARING --> EXPIRED : Validity window elapsed
    PREPARING --> CANCELLED : Doctor cancels

    READY --> DISPENSED : Pharmacist dispenses (dual approval if controlled)
    READY --> NEEDS_ATTENTION : Cold-chain excursion breaks reservation
    READY --> EXPIRED : Hold window or validity elapsed
    READY --> CANCELLED : Doctor cancels

    NEEDS_ATTENTION --> VERIFIED : Pharmacist re-verifies with available stock
    NEEDS_ATTENTION --> CANCELLED : Doctor cancels
    NEEDS_ATTENTION --> EXPIRED : Validity window elapsed

    DISPENSED --> [*]
    REJECTED --> [*]
    CANCELLED --> [*]
    EXPIRED --> [*]
```

## 2. Pickup Booking State Machine

```mermaid
stateDiagram-v2
    [*] --> CONFIRMED : Patient books slot for READY prescription
    CONFIRMED --> CHECKED_IN : Pharmacist checks in patient
    CONFIRMED --> CANCELLED : Patient cancels before cutoff
    CONFIRMED --> NO_SHOW : Scheduled job after slot end

    CHECKED_IN --> COMPLETED : Prescription dispensed at counter

    COMPLETED --> [*]
    CANCELLED --> [*]
    NO_SHOW --> [*]
```

## 3. FEFO Stock Reservation Flow

```mermaid
flowchart TD
    Start["Verify Prescription Item (drugId, qty)"] --> Lock["Begin PG Transaction and Lock Eligible Batches (FOR UPDATE)"]
    Lock --> Filter["Filter: pharmacyId match, status = AVAILABLE, expiryDate >= today + minShelfLifeDays, available > 0"]
    Filter --> Sort["Order by expiryDate ASC, id ASC (FEFO)"]
    Sort --> Loop{"More qty needed and batches left?"}
    Loop -- Yes --> Allocate["Allocate take = min(remaining, batch.on_hand - batch.reserved)"]
    Allocate --> UpdateBatch["Increment batch.quantity_reserved by take"]
    UpdateBatch --> InsertRes["Insert Reservation (ACTIVE) + StockLedger (RESERVE)"]
    InsertRes --> Loop
    Loop -- No --> CheckDone{"remaining == 0?"}
    CheckDone -- Yes --> Commit["Commit Transaction (All Items Reserved)"]
    CheckDone -- No --> Rollback["Rollback Entire Transaction -> INSUFFICIENT_STOCK"]
```

## 4. Cross-Database Cold-Chain Excursion Flow

```mermaid
sequenceDiagram
    participant Sensor as IoT Sensor / Simulator
    participant API as Cold-Chain Service
    participant Mongo as MongoDB (Logs & Excursions)
    participant PG as PostgreSQL (Batches, Reservations, Bookings)

    Sensor->>API: POST /cold-chain/readings (x-sensor-key)
    API->>Mongo: Insert temperature_logs document
    API->>Mongo: Check continuous out-of-range duration > maxExcursionMinutes
    alt Duration exceeded and no ACTIVE excursion exists
        API->>Mongo: Create excursion_events (status: ACTIVE)
        API->>PG: BEGIN TRANSACTION
        PG->>PG: Set AVAILABLE batches in refrigerator to QUARANTINED
        loop For each ACTIVE reservation on quarantined batches
            PG->>PG: Attempt FEFO re-allocation from other AVAILABLE batches
            alt Re-allocation succeeds
                PG->>PG: Release old reservation + create new RESERVE ledger & reservation
            else Re-allocation impossible
                PG->>PG: Set prescription = NEEDS_ATTENTION & pickup_booking.is_at_risk = true
            end
        end
        PG->>PG: Insert notifications for pharmacists, admin, and affected patients
        API->>PG: COMMIT TRANSACTION
        API->>Mongo: Update excursion_events summary + write audit_logs
    end
```
