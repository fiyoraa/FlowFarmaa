# FlowFarmaa Data Dictionary

This document describes every PostgreSQL table (defined in [schema.prisma](../apps/api/prisma/schema.prisma) and [migration.sql](../apps/api/prisma/migrations/20261207000000_init/migration.sql)) and every MongoDB collection (defined in `apps/api/src/database/schemas/`).

---

## 1. PostgreSQL Tables

### `pharmacies`

Represents hospital outpatient pharmacy depots. Pharmacists and pharmacy admins are scoped to a single pharmacy.

| Column                          | Type        | Constraints                | Description                                            |
| ------------------------------- | ----------- | -------------------------- | ------------------------------------------------------ |
| `id`                            | `uuid`      | PK                         | Pharmacy depot identifier                              |
| `code`                          | `text`      | `UNIQUE`, `NOT NULL`       | Short depot code (e.g., `DEPOT-A`)                     |
| `name`                          | `text`      | `NOT NULL`                 | Depot display name                                     |
| `hospital_name`                 | `text`      | `NOT NULL`                 | Parent hospital name                                   |
| `location`                      | `text`      | `NOT NULL`                 | Physical wing/floor description                        |
| `non_compounded_target_minutes` | `integer`   | `NOT NULL`, default `30`   | Service-time target for standard prescriptions         |
| `compounded_target_minutes`     | `integer`   | `NOT NULL`, default `60`   | Service-time target for compounded prescriptions       |
| `prescription_validity_days`    | `integer`   | `NOT NULL`, default `3`    | Days before an un-dispensed prescription expires       |
| `ready_hold_hours`              | `integer`   | `NOT NULL`, default `24`   | Hours a `READY` reservation is held before release     |
| `min_remaining_shelf_life_days` | `integer`   | `NOT NULL`, default `30`   | Minimum days until expiry required for FEFO allocation |
| `cancel_cutoff_minutes`         | `integer`   | `NOT NULL`, default `30`   | Minutes before pickup slot start when cancel closes    |
| `is_active`                     | `boolean`   | `NOT NULL`, default `true` | Active status flag                                     |
| `created_at`, `updated_at`      | `timestamp` | `NOT NULL`                 | Audit timestamps                                       |

### `users`

Authentication accounts across all 4 RBAC roles.

| Column                     | Type        | Constraints                    | Description                                            |
| -------------------------- | ----------- | ------------------------------ | ------------------------------------------------------ |
| `id`                       | `uuid`      | PK                             | User identifier                                        |
| `email`                    | `text`      | `UNIQUE`, `NOT NULL`           | Login email                                            |
| `password_hash`            | `text`      | `NOT NULL`                     | Bcrypt hash (never returned by API)                    |
| `full_name`                | `text`      | `NOT NULL`                     | Display name                                           |
| `role`                     | `UserRole`  | `NOT NULL`                     | `PATIENT`, `DOCTOR`, `PHARMACIST`, `PHARMACY_ADMIN`    |
| `pharmacy_id`              | `uuid`      | FK -> `pharmacies.id`, `CHECK` | Required when role is `PHARMACIST` or `PHARMACY_ADMIN` |
| `license_number`           | `text`      | Nullable                       | Fictional professional registration number             |
| `is_active`                | `boolean`   | `NOT NULL`, default `true`     | Account enabled flag                                   |
| `created_at`, `updated_at` | `timestamp` | `NOT NULL`                     | Audit timestamps                                       |

### `refresh_tokens`

Hashed refresh tokens supporting rotation and revocation.

| Column                   | Type        | Constraints                  | Description                               |
| ------------------------ | ----------- | ---------------------------- | ----------------------------------------- |
| `id`                     | `uuid`      | PK                           | Token record ID                           |
| `user_id`                | `uuid`      | FK -> `users.id` (`CASCADE`) | Token owner                               |
| `token_hash`             | `text`      | `UNIQUE`, `NOT NULL`         | SHA-256/hash of raw refresh token         |
| `expires_at`             | `timestamp` | `NOT NULL`                   | Token expiration timestamp                |
| `revoked_at`             | `timestamp` | Nullable                     | Revocation timestamp (logout or rotation) |
| `replaced_by_token_hash` | `text`      | Nullable                     | Replacement token hash on rotation        |
| `created_at`             | `timestamp` | `NOT NULL`                   | Creation timestamp                        |

### `patients`

Outpatient profiles identified by fictional Medical Record Number (MRN).

| Column                     | Type        | Constraints                | Description                                        |
| -------------------------- | ----------- | -------------------------- | -------------------------------------------------- |
| `id`                       | `uuid`      | PK                         | Patient identifier                                 |
| `user_id`                  | `uuid`      | `UNIQUE`, FK -> `users.id` | Optional linked portal user account                |
| `medical_record_number`    | `text`      | `UNIQUE`, `NOT NULL`       | Fictional MRN (e.g., `MRN-2026-0001`)              |
| `full_name`                | `text`      | `NOT NULL`                 | Patient full name                                  |
| `date_of_birth`            | `date`      | `NOT NULL`                 | Used with MRN to claim patient portal registration |
| `phone`                    | `text`      | Nullable                   | Fictional contact phone                            |
| `created_at`, `updated_at` | `timestamp` | `NOT NULL`                 | Audit timestamps                                   |

### `patient_allergies`

Known allergies checked during pharmacist verification (`BR-03`).

| Column          | Type              | Constraints                     | Description                                        |
| --------------- | ----------------- | ------------------------------- | -------------------------------------------------- |
| `id`            | `uuid`            | PK                              | Allergy record ID                                  |
| `patient_id`    | `uuid`            | FK -> `patients.id` (`CASCADE`) | Affected patient                                   |
| `allergen`      | `text`            | `UNIQUE(patient_id, allergen)`  | Drug class or substance token (e.g., `PENICILLIN`) |
| `drug_id`       | `uuid`            | FK -> `drugs.id`, nullable      | Specific drug link if applicable                   |
| `severity`      | `AllergySeverity` | `NOT NULL`                      | `MILD`, `MODERATE`, `SEVERE`                       |
| `reaction_note` | `text`            | Nullable                        | Fictional clinical reaction description            |
| `created_at`    | `timestamp`       | `NOT NULL`                      | Creation timestamp                                 |

### `drugs`

Formulary catalog with controlled-substance and cold-chain metadata.

| Column                     | Type            | Constraints                            | Description                                               |
| -------------------------- | --------------- | -------------------------------------- | --------------------------------------------------------- |
| `id`                       | `uuid`          | PK                                     | Drug identifier                                           |
| `sku`                      | `text`          | `UNIQUE`, `NOT NULL`                   | Internal catalog SKU                                      |
| `generic_name`             | `text`          | `UNIQUE(generic_name, form, strength)` | Generic or clearly fictional name                         |
| `form`                     | `DrugForm`      | `NOT NULL`                             | Dosage form (`TABLET`, `VIAL_PEN`, etc.)                  |
| `strength`                 | `text`          | `NOT NULL`                             | Strength (e.g., `500 mg`, `100 IU/mL`)                    |
| `unit`                     | `text`          | `NOT NULL`, default `'unit'`           | Dispensing unit (`tablet`, `pen`, `vial`, `bottle`)       |
| `drug_class`               | `text`          | `NOT NULL`                             | Therapeutic/allergy class (e.g., `PENICILLIN`, `INSULIN`) |
| `is_controlled`            | `boolean`       | `NOT NULL`, default `false`            | Requires dual pharmacist approval (`BR-04`)               |
| `max_controlled_quantity`  | `integer`       | `CHECK (> 0 if set)`                   | Per-prescription quantity cap for controlled drugs        |
| `requires_cold_chain`      | `boolean`       | `NOT NULL`, default `false`            | Requires refrigerator storage (`BR-15`)                   |
| `reorder_level`            | `integer`       | `CHECK (>= 0)`, default `20`           | Low-stock notification threshold (`BR-10`)                |
| `unit_price`               | `decimal(12,2)` | `CHECK (>= 0)`, default `0`            | Fictional unit price for value-at-risk reporting          |
| `is_active`                | `boolean`       | `NOT NULL`, default `true`             | Formulary active flag                                     |
| `created_at`, `updated_at` | `timestamp`     | `NOT NULL`                             | Audit timestamps                                          |

### `drug_interactions`

Pairwise interaction rules with canonical ID ordering (`drug_a_id < drug_b_id`).

| Column       | Type                  | Constraints                  | Description                                                        |
| ------------ | --------------------- | ---------------------------- | ------------------------------------------------------------------ |
| `id`         | `uuid`                | PK                           | Interaction ID                                                     |
| `drug_a_id`  | `uuid`                | FK -> `drugs.id` (`CASCADE`) | Lexicographically smaller drug UUID                                |
| `drug_b_id`  | `uuid`                | FK -> `drugs.id` (`CASCADE`) | Lexicographically larger drug UUID (`CHECK drug_a_id < drug_b_id`) |
| `severity`   | `InteractionSeverity` | `NOT NULL`                   | `MINOR`, `MODERATE` (warning), `MAJOR` (blocks unless overridden)  |
| `note`       | `text`                | `NOT NULL`                   | Simplified educational interaction explanation                     |
| `created_at` | `timestamp`           | `NOT NULL`                   | Creation timestamp                                                 |

### `storage_locations` & `refrigerators`

Physical storage bins/shelves and cold-chain refrigerators with safe temperature ranges.

| Table / Column                        | Type                  | Constraints                            | Description                                         |
| ------------------------------------- | --------------------- | -------------------------------------- | --------------------------------------------------- |
| `storage_locations.id`                | `uuid`                | PK                                     | Storage location ID                                 |
| `storage_locations.pharmacy_id`       | `uuid`                | FK -> `pharmacies.id`                  | Owning pharmacy depot                               |
| `storage_locations.code`              | `text`                | `UNIQUE`, `NOT NULL`                   | Location code (e.g., `LOC-A-FRIDGE-1`)              |
| `storage_locations.location_type`     | `StorageLocationType` | `NOT NULL`                             | `AMBIENT_SHELF`, `REFRIGERATOR`, `CONTROLLED_VAULT` |
| `refrigerators.id`                    | `uuid`                | PK                                     | Refrigerator ID (also referenced in MongoDB)        |
| `refrigerators.storage_location_id`   | `uuid`                | `UNIQUE`, FK -> `storage_locations.id` | Linked 1:1 storage location                         |
| `refrigerators.code`                  | `text`                | `UNIQUE`, `NOT NULL`                   | Refrigerator code (e.g., `FRIDGE-A1`)               |
| `refrigerators.min_temp_celsius`      | `decimal(5,2)`        | `NOT NULL`, default `2.0`              | Lower safe threshold (`CHECK < max_temp_celsius`)   |
| `refrigerators.max_temp_celsius`      | `decimal(5,2)`        | `NOT NULL`, default `8.0`              | Upper safe threshold                                |
| `refrigerators.max_excursion_minutes` | `integer`             | `CHECK (> 0)`, default `30`            | Out-of-range duration before excursion triggers     |
| `refrigerators.sensor_api_key_hash`   | `text`                | `NOT NULL`                             | Hashed IoT API key for `POST /cold-chain/readings`  |

### `batches`

Batch-level physical stock balances. Available quantity = `quantity_on_hand - quantity_reserved`.

| Column                | Type          | Constraints                                  | Description                                       |
| --------------------- | ------------- | -------------------------------------------- | ------------------------------------------------- |
| `id`                  | `uuid`        | PK                                           | Batch ID                                          |
| `pharmacy_id`         | `uuid`        | FK -> `pharmacies.id`                        | Owning pharmacy depot                             |
| `drug_id`             | `uuid`        | FK -> `drugs.id`                             | Drug catalog item                                 |
| `storage_location_id` | `uuid`        | FK -> `storage_locations.id`                 | Physical storage location                         |
| `refrigerator_id`     | `uuid`        | FK -> `refrigerators.id`, nullable           | Set for cold-chain batches                        |
| `batch_number`        | `text`        | `UNIQUE(pharmacy_id, drug_id, batch_number)` | Manufacturer lot code                             |
| `manufactured_date`   | `date`        | Nullable                                     | Optional manufacture date                         |
| `expiry_date`         | `date`        | `NOT NULL`                                   | Expiration date used for FEFO sorting             |
| `quantity_on_hand`    | `integer`     | `CHECK (>= 0)`                               | Physical units on hand                            |
| `quantity_reserved`   | `integer`     | `CHECK (>= 0 AND <= quantity_on_hand)`       | Units reserved for verified prescriptions         |
| `status`              | `BatchStatus` | `NOT NULL`, default `AVAILABLE`              | `AVAILABLE`, `QUARANTINED`, `EXPIRED`, `DEPLETED` |

### `stock_ledger`

Append-only stock movement ledger (`BR-06`). Sum of `on_hand_delta` equals `batches.quantity_on_hand`; sum of `reserved_delta` equals `batches.quantity_reserved`.

| Column                   | Type                 | Constraints                        | Description                                                      |
| ------------------------ | -------------------- | ---------------------------------- | ---------------------------------------------------------------- |
| `id`                     | `uuid`               | PK                                 | Ledger entry ID                                                  |
| `batch_id`               | `uuid`               | FK -> `batches.id`                 | Target batch                                                     |
| `pharmacy_id`            | `uuid`               | FK -> `pharmacies.id`              | Target pharmacy depot                                            |
| `movement_type`          | `LedgerMovementType` | `NOT NULL`                         | `RECEIVE`, `RESERVE`, `RELEASE`, `DISPENSE`, `ADJUST`, `DISCARD` |
| `quantity`               | `integer`            | `CHECK (> 0)`                      | Absolute unit magnitude                                          |
| `on_hand_delta`          | `integer`            | `NOT NULL`                         | Signed change to `quantity_on_hand`                              |
| `reserved_delta`         | `integer`            | `NOT NULL`                         | Signed change to `quantity_reserved`                             |
| `balance_on_hand_after`  | `integer`            | `NOT NULL`                         | Snapshot of `quantity_on_hand` after transaction                 |
| `balance_reserved_after` | `integer`            | `NOT NULL`                         | Snapshot of `quantity_reserved` after transaction                |
| `performed_by_user_id`   | `uuid`               | FK -> `users.id`, nullable         | Actor who triggered the movement                                 |
| `prescription_id`        | `uuid`               | FK -> `prescriptions.id`, nullable | Related prescription if applicable                               |
| `reservation_id`         | `uuid`               | FK -> `reservations.id`, nullable  | Related reservation if applicable                                |
| `excursion_event_id`     | `text`               | Nullable                           | MongoDB `excursion_events._id` when triggered by cold chain      |
| `reason`                 | `text`               | `NOT NULL`                         | Mandatory movement justification                                 |
| `created_at`             | `timestamp`          | `NOT NULL`                         | Immutable creation timestamp                                     |

### `prescriptions`, `prescription_items`, `reservations`, `prescription_status_history`

- **`prescriptions`**: Header record tracking workflow `status`, `is_compounded`, doctor, verifier (`verified_by_id`), distinct second approver for controlled drugs (`controlled_approved_by_id`, enforced via `CHECK` constraint `controlled_approved_by_id <> verified_by_id`), dispenser, safety override reason, stage timestamps (`submitted_at`, `verified_at`, `preparing_at`, `ready_at`, `dispensed_at`), and `expires_at`.
- **`prescription_items`**: Line items (`drug_id`, `dose`, `frequency`, `quantity > 0`, `instructions`).
- **`reservations`**: Links a `prescription_item_id` to one or more FEFO-selected `batch_id` allocations (`status`: `ACTIVE | DISPENSED | RELEASED`).
- **`prescription_status_history`**: Append-only stage transition timeline for audit and service-time analytics (`BR-01`, `BR-14`).

### `pickup_counters`, `pickup_slots`, `pickup_bookings`, `notifications`

- **`pickup_counters`**: Pharmacy dispensing counters (`CTR-A1`, `CTR-A2`, `CTR-B1`).
- **`pickup_slots`**: Date + time windows (`end_time > start_time`) with bounded capacity (`capacity > 0`, `0 <= booked <= capacity`).
- **`pickup_bookings`**: Patient reservations for `READY` prescriptions. Partial unique index `pickup_bookings_one_active_per_prescription_idx` allows at most one active booking (`CONFIRMED` or `CHECKED_IN`) per prescription while permitting re-booking after `CANCELLED` or `NO_SHOW`. Includes `is_at_risk` for cold-chain disruptions.
- **`notifications`**: In-app alerts for low stock, near-expiry, expired batches, ready prescriptions, `NEEDS_ATTENTION` escalations, and cold-chain excursions.

---

## 2. MongoDB Collections

### `temperature_logs`

High-volume IoT temperature telemetry.

- **Fields:** `refrigeratorId` (UUID string), `pharmacyId` (UUID string), `temperatureCelsius` (number), `minSafeCelsius` (number), `maxSafeCelsius` (number), `isOutOfRange` (boolean), `recordedAt` (Date), `ingestedAt` (Date).
- **Indexes:** `{ refrigeratorId: 1, recordedAt: -1 }`, `{ pharmacyId: 1, recordedAt: -1 }`, and 90-day TTL `{ recordedAt: 1 }` (`expireAfterSeconds: 7776000`).

### `excursion_events`

Lifecycle record for each continuous out-of-range refrigerator excursion.

- **Fields:** `refrigeratorId`, `pharmacyId`, `status` (`ACTIVE | RESOLVED`), `startedAt`, `detectedAt`, `resolvedAt`, `peakTemperatureCelsius`, `minTemperatureCelsius`, `thresholdMinCelsius`, `thresholdMaxCelsius`, `quarantinedBatchIds` (`string[]`), `reallocatedReservationCount` (`number`), `needsAttentionPrescriptionIds` (`string[]`), `resolutions` (`{ batchId, action: 'DISCARD' | 'RELEASE', resolvedByUserId, reason, resolvedAt }[]`).
- **Indexes:** `{ refrigeratorId: 1, status: 1 }`, `{ pharmacyId: 1, detectedAt: -1 }`.

### `audit_logs`

Cross-entity immutable audit trail (`BR-18`).

- **Fields:** `actorUserId`, `actorRole`, `pharmacyId`, `action`, `entityType`, `entityId`, `before` (`Mixed`), `after` (`Mixed`), `metadata` (`Mixed`), `occurredAt` (Date).
- **Indexes:** `{ entityType: 1, entityId: 1, occurredAt: -1 }`, `{ actorUserId: 1, occurredAt: -1 }`, `{ action: 1, occurredAt: -1 }`.
