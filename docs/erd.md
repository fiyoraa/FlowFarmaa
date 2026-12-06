# FlowFarmaa Entity Relationship Diagram (ERD)

FlowFarmaa uses a polyglot persistence architecture:

- **PostgreSQL (18 tables)** is the ACID source of truth for identity, drug catalog, batch inventory, append-only stock ledger, prescriptions, FEFO reservations, pickup slots/bookings, and notifications.
- **MongoDB (3 collections)** stores high-volume refrigerator temperature telemetry, excursion events, and polymorphic audit logs, linked logically via PostgreSQL UUIDs.

## PostgreSQL Relational Schema

```mermaid
erDiagram
    PHARMACIES ||--o{ USERS : "employs"
    PHARMACIES ||--o{ STORAGE_LOCATIONS : "contains"
    PHARMACIES ||--o{ REFRIGERATORS : "operates"
    PHARMACIES ||--o{ BATCHES : "holds"
    PHARMACIES ||--o{ STOCK_LEDGER : "records"
    PHARMACIES ||--o{ PRESCRIPTIONS : "fulfills"
    PHARMACIES ||--o{ PICKUP_COUNTERS : "provides"
    PHARMACIES ||--o{ NOTIFICATIONS : "receives"

    USERS ||--o{ REFRESH_TOKENS : "owns"
    USERS ||--o| PATIENTS : "links_to"
    USERS ||--o{ PRESCRIPTIONS : "prescribes_or_approves"
    USERS ||--o{ STOCK_LEDGER : "performs"
    USERS ||--o{ PRESCRIPTION_STATUS_HISTORY : "transitions"
    USERS ||--o{ NOTIFICATIONS : "targeted_by"

    PATIENTS ||--o{ PATIENT_ALLERGIES : "has"
    PATIENTS ||--o{ PRESCRIPTIONS : "receives"
    PATIENTS ||--o{ PICKUP_BOOKINGS : "books"

    DRUGS ||--o{ PATIENT_ALLERGIES : "referenced_by"
    DRUGS ||--o{ DRUG_INTERACTIONS : "drug_a"
    DRUGS ||--o{ DRUG_INTERACTIONS : "drug_b"
    DRUGS ||--o{ BATCHES : "stocked_as"
    DRUGS ||--o{ PRESCRIPTION_ITEMS : "ordered_in"

    STORAGE_LOCATIONS ||--o| REFRIGERATORS : "houses"
    STORAGE_LOCATIONS ||--o{ BATCHES : "stores"
    REFRIGERATORS ||--o{ BATCHES : "chills"

    BATCHES ||--o{ STOCK_LEDGER : "tracks"
    BATCHES ||--o{ RESERVATIONS : "allocates"

    PRESCRIPTIONS ||--o{ PRESCRIPTION_ITEMS : "contains"
    PRESCRIPTIONS ||--o{ PRESCRIPTION_STATUS_HISTORY : "logs"
    PRESCRIPTIONS ||--o{ STOCK_LEDGER : "references"
    PRESCRIPTIONS ||--o{ PICKUP_BOOKINGS : "scheduled_for"

    PRESCRIPTION_ITEMS ||--o{ RESERVATIONS : "reserved_via"
    RESERVATIONS ||--o{ STOCK_LEDGER : "traces"

    PICKUP_COUNTERS ||--o{ PICKUP_SLOTS : "offers"
    PICKUP_SLOTS ||--o{ PICKUP_BOOKINGS : "booked_by"

    PHARMACIES {
        uuid id PK
        string code UK
        string name
        string hospital_name
        int non_compounded_target_minutes
        int compounded_target_minutes
    }

    USERS {
        uuid id PK
        string email UK
        string password_hash
        string full_name
        enum role
        uuid pharmacy_id FK
        boolean is_active
    }

    REFRESH_TOKENS {
        uuid id PK
        uuid user_id FK
        string token_hash UK
        datetime expires_at
        datetime revoked_at
    }

    PATIENTS {
        uuid id PK
        uuid user_id FK
        string medical_record_number UK
        string full_name
        date date_of_birth
    }

    PATIENT_ALLERGIES {
        uuid id PK
        uuid patient_id FK
        string allergen
        uuid drug_id FK
        enum severity
    }

    DRUGS {
        uuid id PK
        string sku UK
        string generic_name
        enum form
        string strength
        string drug_class
        boolean is_controlled
        int max_controlled_quantity
        boolean requires_cold_chain
        int reorder_level
    }

    DRUG_INTERACTIONS {
        uuid id PK
        uuid drug_a_id FK
        uuid drug_b_id FK
        enum severity
        string note
    }

    STORAGE_LOCATIONS {
        uuid id PK
        uuid pharmacy_id FK
        string code UK
        string name
        enum location_type
    }

    REFRIGERATORS {
        uuid id PK
        uuid pharmacy_id FK
        uuid storage_location_id FK
        string code UK
        decimal min_temp_celsius
        decimal max_temp_celsius
        int max_excursion_minutes
        string sensor_api_key_hash
    }

    BATCHES {
        uuid id PK
        uuid pharmacy_id FK
        uuid drug_id FK
        uuid storage_location_id FK
        uuid refrigerator_id FK
        string batch_number
        date expiry_date
        int quantity_on_hand
        int quantity_reserved
        enum status
    }

    STOCK_LEDGER {
        uuid id PK
        uuid batch_id FK
        uuid pharmacy_id FK
        enum movement_type
        int quantity
        int on_hand_delta
        int reserved_delta
        int balance_on_hand_after
        int balance_reserved_after
        uuid performed_by_user_id FK
        uuid prescription_id FK
        uuid reservation_id FK
        string excursion_event_id
    }

    PRESCRIPTIONS {
        uuid id PK
        string prescription_number UK
        uuid pharmacy_id FK
        uuid patient_id FK
        uuid doctor_id FK
        enum status
        boolean is_compounded
        uuid verified_by_id FK
        uuid controlled_approved_by_id FK
        uuid dispensed_by_id FK
        datetime submitted_at
        datetime expires_at
    }

    PRESCRIPTION_ITEMS {
        uuid id PK
        uuid prescription_id FK
        uuid drug_id FK
        string dose
        string frequency
        int quantity
    }

    RESERVATIONS {
        uuid id PK
        uuid prescription_item_id FK
        uuid batch_id FK
        int quantity
        enum status
        datetime expires_at
    }

    PRESCRIPTION_STATUS_HISTORY {
        uuid id PK
        uuid prescription_id FK
        enum from_status
        enum to_status
        uuid changed_by_user_id FK
        datetime changed_at
    }

    PICKUP_COUNTERS {
        uuid id PK
        uuid pharmacy_id FK
        string code UK
        string name
    }

    PICKUP_SLOTS {
        uuid id PK
        uuid counter_id FK
        date slot_date
        datetime start_time
        datetime end_time
        int capacity
        int booked
    }

    PICKUP_BOOKINGS {
        uuid id PK
        uuid prescription_id FK
        uuid slot_id FK
        uuid patient_id FK
        string booking_code UK
        enum status
        boolean is_at_risk
    }

    NOTIFICATIONS {
        uuid id PK
        uuid user_id FK
        uuid pharmacy_id FK
        enum target_role
        enum type
        string title
        boolean is_read
    }
```

## Cross-Database Logical Links (PostgreSQL <-> MongoDB)

```mermaid
flowchart LR
    PG_FRIDGE["PostgreSQL: refrigerators.id"] -. "refrigeratorId (UUID)" .-> MG_TEMP["MongoDB: temperature_logs"]
    PG_FRIDGE -. "refrigeratorId (UUID)" .-> MG_EXC["MongoDB: excursion_events"]
    MG_EXC -. "excursionEventId (_id string)" .-> PG_LEDGER["PostgreSQL: stock_ledger"]
    PG_USERS["PostgreSQL: users.id / entities"] -. "actorUserId & entityId (UUID)" .-> MG_AUDIT["MongoDB: audit_logs"]
```
