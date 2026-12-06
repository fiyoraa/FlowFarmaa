-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('PATIENT', 'DOCTOR', 'PHARMACIST', 'PHARMACY_ADMIN');

-- CreateEnum
CREATE TYPE "AllergySeverity" AS ENUM ('MILD', 'MODERATE', 'SEVERE');

-- CreateEnum
CREATE TYPE "DrugForm" AS ENUM ('TABLET', 'CAPSULE', 'SYRUP', 'INJECTION', 'VIAL_PEN', 'INHALER', 'TOPICAL');

-- CreateEnum
CREATE TYPE "InteractionSeverity" AS ENUM ('MINOR', 'MODERATE', 'MAJOR');

-- CreateEnum
CREATE TYPE "StorageLocationType" AS ENUM ('AMBIENT_SHELF', 'REFRIGERATOR', 'CONTROLLED_VAULT');

-- CreateEnum
CREATE TYPE "BatchStatus" AS ENUM ('AVAILABLE', 'QUARANTINED', 'EXPIRED', 'DEPLETED');

-- CreateEnum
CREATE TYPE "LedgerMovementType" AS ENUM ('RECEIVE', 'RESERVE', 'RELEASE', 'DISPENSE', 'ADJUST', 'DISCARD');

-- CreateEnum
CREATE TYPE "PrescriptionStatus" AS ENUM ('SUBMITTED', 'VERIFIED', 'PREPARING', 'READY', 'DISPENSED', 'REJECTED', 'CANCELLED', 'EXPIRED', 'NEEDS_ATTENTION');

-- CreateEnum
CREATE TYPE "ReservationStatus" AS ENUM ('ACTIVE', 'DISPENSED', 'RELEASED');

-- CreateEnum
CREATE TYPE "PickupBookingStatus" AS ENUM ('CONFIRMED', 'CHECKED_IN', 'COMPLETED', 'CANCELLED', 'NO_SHOW');

-- CreateEnum
CREATE TYPE "NotificationType" AS ENUM ('LOW_STOCK', 'NEAR_EXPIRY', 'BATCH_EXPIRED', 'PRESCRIPTION_READY', 'PRESCRIPTION_NEEDS_ATTENTION', 'COLD_CHAIN_EXCURSION', 'PICKUP_AT_RISK', 'SYSTEM');

-- CreateTable
CREATE TABLE "pharmacies" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "hospital_name" TEXT NOT NULL,
    "location" TEXT NOT NULL,
    "non_compounded_target_minutes" INTEGER NOT NULL DEFAULT 30,
    "compounded_target_minutes" INTEGER NOT NULL DEFAULT 60,
    "prescription_validity_days" INTEGER NOT NULL DEFAULT 3,
    "ready_hold_hours" INTEGER NOT NULL DEFAULT 24,
    "min_remaining_shelf_life_days" INTEGER NOT NULL DEFAULT 30,
    "cancel_cutoff_minutes" INTEGER NOT NULL DEFAULT 30,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "pharmacies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "full_name" TEXT NOT NULL,
    "role" "UserRole" NOT NULL,
    "pharmacy_id" UUID,
    "license_number" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "refresh_tokens" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "token_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "revoked_at" TIMESTAMP(3),
    "replaced_by_token_hash" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "refresh_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "patients" (
    "id" UUID NOT NULL,
    "user_id" UUID,
    "medical_record_number" TEXT NOT NULL,
    "full_name" TEXT NOT NULL,
    "date_of_birth" DATE NOT NULL,
    "phone" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "patients_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "patient_allergies" (
    "id" UUID NOT NULL,
    "patient_id" UUID NOT NULL,
    "allergen" TEXT NOT NULL,
    "drug_id" UUID,
    "severity" "AllergySeverity" NOT NULL,
    "reaction_note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "patient_allergies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "drugs" (
    "id" UUID NOT NULL,
    "sku" TEXT NOT NULL,
    "generic_name" TEXT NOT NULL,
    "form" "DrugForm" NOT NULL,
    "strength" TEXT NOT NULL,
    "unit" TEXT NOT NULL DEFAULT 'unit',
    "drug_class" TEXT NOT NULL,
    "is_controlled" BOOLEAN NOT NULL DEFAULT false,
    "max_controlled_quantity" INTEGER,
    "requires_cold_chain" BOOLEAN NOT NULL DEFAULT false,
    "reorder_level" INTEGER NOT NULL DEFAULT 20,
    "unit_price" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "drugs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "drug_interactions" (
    "id" UUID NOT NULL,
    "drug_a_id" UUID NOT NULL,
    "drug_b_id" UUID NOT NULL,
    "severity" "InteractionSeverity" NOT NULL,
    "note" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "drug_interactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "storage_locations" (
    "id" UUID NOT NULL,
    "pharmacy_id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "location_type" "StorageLocationType" NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "storage_locations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "refrigerators" (
    "id" UUID NOT NULL,
    "pharmacy_id" UUID NOT NULL,
    "storage_location_id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "min_temp_celsius" DECIMAL(5,2) NOT NULL DEFAULT 2.0,
    "max_temp_celsius" DECIMAL(5,2) NOT NULL DEFAULT 8.0,
    "max_excursion_minutes" INTEGER NOT NULL DEFAULT 30,
    "sensor_api_key_hash" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "refrigerators_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "batches" (
    "id" UUID NOT NULL,
    "pharmacy_id" UUID NOT NULL,
    "drug_id" UUID NOT NULL,
    "storage_location_id" UUID NOT NULL,
    "refrigerator_id" UUID,
    "batch_number" TEXT NOT NULL,
    "manufactured_date" DATE,
    "expiry_date" DATE NOT NULL,
    "quantity_on_hand" INTEGER NOT NULL DEFAULT 0,
    "quantity_reserved" INTEGER NOT NULL DEFAULT 0,
    "status" "BatchStatus" NOT NULL DEFAULT 'AVAILABLE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "batches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stock_ledger" (
    "id" UUID NOT NULL,
    "batch_id" UUID NOT NULL,
    "pharmacy_id" UUID NOT NULL,
    "movement_type" "LedgerMovementType" NOT NULL,
    "quantity" INTEGER NOT NULL,
    "on_hand_delta" INTEGER NOT NULL,
    "reserved_delta" INTEGER NOT NULL,
    "balance_on_hand_after" INTEGER NOT NULL,
    "balance_reserved_after" INTEGER NOT NULL,
    "performed_by_user_id" UUID,
    "prescription_id" UUID,
    "reservation_id" UUID,
    "excursion_event_id" TEXT,
    "reason" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "stock_ledger_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "prescriptions" (
    "id" UUID NOT NULL,
    "prescription_number" TEXT NOT NULL,
    "pharmacy_id" UUID NOT NULL,
    "patient_id" UUID NOT NULL,
    "doctor_id" UUID NOT NULL,
    "status" "PrescriptionStatus" NOT NULL DEFAULT 'SUBMITTED',
    "is_compounded" BOOLEAN NOT NULL DEFAULT false,
    "clinical_notes" TEXT,
    "rejection_reason" TEXT,
    "safety_override_reason" TEXT,
    "verified_by_id" UUID,
    "controlled_approved_by_id" UUID,
    "dispensed_by_id" UUID,
    "submitted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "verified_at" TIMESTAMP(3),
    "preparing_at" TIMESTAMP(3),
    "ready_at" TIMESTAMP(3),
    "dispensed_at" TIMESTAMP(3),
    "expires_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "prescriptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "prescription_items" (
    "id" UUID NOT NULL,
    "prescription_id" UUID NOT NULL,
    "drug_id" UUID NOT NULL,
    "dose" TEXT NOT NULL,
    "frequency" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "instructions" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "prescription_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reservations" (
    "id" UUID NOT NULL,
    "prescription_item_id" UUID NOT NULL,
    "batch_id" UUID NOT NULL,
    "quantity" INTEGER NOT NULL,
    "status" "ReservationStatus" NOT NULL DEFAULT 'ACTIVE',
    "expires_at" TIMESTAMP(3),
    "released_reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "reservations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "prescription_status_history" (
    "id" UUID NOT NULL,
    "prescription_id" UUID NOT NULL,
    "from_status" "PrescriptionStatus",
    "to_status" "PrescriptionStatus" NOT NULL,
    "changed_by_user_id" UUID,
    "reason" TEXT,
    "changed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "prescription_status_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pickup_counters" (
    "id" UUID NOT NULL,
    "pharmacy_id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "pickup_counters_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pickup_slots" (
    "id" UUID NOT NULL,
    "counter_id" UUID NOT NULL,
    "slot_date" DATE NOT NULL,
    "start_time" TIMESTAMP(3) NOT NULL,
    "end_time" TIMESTAMP(3) NOT NULL,
    "capacity" INTEGER NOT NULL,
    "booked" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "pickup_slots_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pickup_bookings" (
    "id" UUID NOT NULL,
    "prescription_id" UUID NOT NULL,
    "slot_id" UUID NOT NULL,
    "patient_id" UUID NOT NULL,
    "booking_code" TEXT NOT NULL,
    "status" "PickupBookingStatus" NOT NULL DEFAULT 'CONFIRMED',
    "is_at_risk" BOOLEAN NOT NULL DEFAULT false,
    "at_risk_reason" TEXT,
    "checked_in_at" TIMESTAMP(3),
    "completed_at" TIMESTAMP(3),
    "cancelled_at" TIMESTAMP(3),
    "cancel_reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "pickup_bookings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" UUID NOT NULL,
    "user_id" UUID,
    "pharmacy_id" UUID,
    "target_role" "UserRole",
    "type" "NotificationType" NOT NULL,
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "related_entity_type" TEXT,
    "related_entity_id" TEXT,
    "is_read" BOOLEAN NOT NULL DEFAULT false,
    "read_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "pharmacies_code_key" ON "pharmacies"("code");

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE INDEX "users_pharmacy_id_role_idx" ON "users"("pharmacy_id", "role");

-- CreateIndex
CREATE UNIQUE INDEX "refresh_tokens_token_hash_key" ON "refresh_tokens"("token_hash");

-- CreateIndex
CREATE INDEX "refresh_tokens_user_id_expires_at_idx" ON "refresh_tokens"("user_id", "expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "patients_user_id_key" ON "patients"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "patients_medical_record_number_key" ON "patients"("medical_record_number");

-- CreateIndex
CREATE INDEX "patients_medical_record_number_date_of_birth_idx" ON "patients"("medical_record_number", "date_of_birth");

-- CreateIndex
CREATE INDEX "patient_allergies_patient_id_idx" ON "patient_allergies"("patient_id");

-- CreateIndex
CREATE UNIQUE INDEX "patient_allergies_patient_id_allergen_key" ON "patient_allergies"("patient_id", "allergen");

-- CreateIndex
CREATE UNIQUE INDEX "drugs_sku_key" ON "drugs"("sku");

-- CreateIndex
CREATE INDEX "drugs_drug_class_idx" ON "drugs"("drug_class");

-- CreateIndex
CREATE INDEX "drugs_is_controlled_idx" ON "drugs"("is_controlled");

-- CreateIndex
CREATE INDEX "drugs_requires_cold_chain_idx" ON "drugs"("requires_cold_chain");

-- CreateIndex
CREATE UNIQUE INDEX "drugs_generic_name_form_strength_key" ON "drugs"("generic_name", "form", "strength");

-- CreateIndex
CREATE INDEX "drug_interactions_drug_b_id_idx" ON "drug_interactions"("drug_b_id");

-- CreateIndex
CREATE UNIQUE INDEX "drug_interactions_drug_a_id_drug_b_id_key" ON "drug_interactions"("drug_a_id", "drug_b_id");

-- CreateIndex
CREATE UNIQUE INDEX "storage_locations_code_key" ON "storage_locations"("code");

-- CreateIndex
CREATE INDEX "storage_locations_pharmacy_id_location_type_idx" ON "storage_locations"("pharmacy_id", "location_type");

-- CreateIndex
CREATE UNIQUE INDEX "refrigerators_storage_location_id_key" ON "refrigerators"("storage_location_id");

-- CreateIndex
CREATE UNIQUE INDEX "refrigerators_code_key" ON "refrigerators"("code");

-- CreateIndex
CREATE INDEX "refrigerators_pharmacy_id_is_active_idx" ON "refrigerators"("pharmacy_id", "is_active");

-- CreateIndex
CREATE INDEX "batches_pharmacy_id_drug_id_status_expiry_date_idx" ON "batches"("pharmacy_id", "drug_id", "status", "expiry_date");

-- CreateIndex
CREATE INDEX "batches_drug_id_expiry_date_idx" ON "batches"("drug_id", "expiry_date");

-- CreateIndex
CREATE INDEX "batches_refrigerator_id_status_idx" ON "batches"("refrigerator_id", "status");

-- CreateIndex
CREATE INDEX "batches_status_expiry_date_idx" ON "batches"("status", "expiry_date");

-- CreateIndex
CREATE UNIQUE INDEX "batches_pharmacy_id_drug_id_batch_number_key" ON "batches"("pharmacy_id", "drug_id", "batch_number");

-- CreateIndex
CREATE INDEX "stock_ledger_batch_id_created_at_idx" ON "stock_ledger"("batch_id", "created_at");

-- CreateIndex
CREATE INDEX "stock_ledger_pharmacy_id_created_at_idx" ON "stock_ledger"("pharmacy_id", "created_at");

-- CreateIndex
CREATE INDEX "stock_ledger_prescription_id_idx" ON "stock_ledger"("prescription_id");

-- CreateIndex
CREATE UNIQUE INDEX "prescriptions_prescription_number_key" ON "prescriptions"("prescription_number");

-- CreateIndex
CREATE INDEX "prescriptions_pharmacy_id_status_submitted_at_idx" ON "prescriptions"("pharmacy_id", "status", "submitted_at");

-- CreateIndex
CREATE INDEX "prescriptions_patient_id_submitted_at_idx" ON "prescriptions"("patient_id", "submitted_at");

-- CreateIndex
CREATE INDEX "prescriptions_doctor_id_submitted_at_idx" ON "prescriptions"("doctor_id", "submitted_at");

-- CreateIndex
CREATE INDEX "prescriptions_status_expires_at_idx" ON "prescriptions"("status", "expires_at");

-- CreateIndex
CREATE INDEX "prescription_items_prescription_id_idx" ON "prescription_items"("prescription_id");

-- CreateIndex
CREATE INDEX "prescription_items_drug_id_idx" ON "prescription_items"("drug_id");

-- CreateIndex
CREATE INDEX "reservations_prescription_item_id_status_idx" ON "reservations"("prescription_item_id", "status");

-- CreateIndex
CREATE INDEX "reservations_batch_id_status_idx" ON "reservations"("batch_id", "status");

-- CreateIndex
CREATE INDEX "reservations_status_expires_at_idx" ON "reservations"("status", "expires_at");

-- CreateIndex
CREATE INDEX "prescription_status_history_prescription_id_changed_at_idx" ON "prescription_status_history"("prescription_id", "changed_at");

-- CreateIndex
CREATE UNIQUE INDEX "pickup_counters_code_key" ON "pickup_counters"("code");

-- CreateIndex
CREATE INDEX "pickup_counters_pharmacy_id_idx" ON "pickup_counters"("pharmacy_id");

-- CreateIndex
CREATE INDEX "pickup_slots_slot_date_counter_id_idx" ON "pickup_slots"("slot_date", "counter_id");

-- CreateIndex
CREATE UNIQUE INDEX "pickup_slots_counter_id_start_time_key" ON "pickup_slots"("counter_id", "start_time");

-- CreateIndex
CREATE UNIQUE INDEX "pickup_bookings_booking_code_key" ON "pickup_bookings"("booking_code");

-- CreateIndex
CREATE INDEX "pickup_bookings_slot_id_status_idx" ON "pickup_bookings"("slot_id", "status");

-- CreateIndex
CREATE INDEX "pickup_bookings_patient_id_created_at_idx" ON "pickup_bookings"("patient_id", "created_at");

-- CreateIndex
CREATE INDEX "pickup_bookings_prescription_id_status_idx" ON "pickup_bookings"("prescription_id", "status");

-- CreateIndex
CREATE INDEX "notifications_user_id_is_read_created_at_idx" ON "notifications"("user_id", "is_read", "created_at");

-- CreateIndex
CREATE INDEX "notifications_pharmacy_id_is_read_created_at_idx" ON "notifications"("pharmacy_id", "is_read", "created_at");

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_pharmacy_id_fkey" FOREIGN KEY ("pharmacy_id") REFERENCES "pharmacies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "patients" ADD CONSTRAINT "patients_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "patient_allergies" ADD CONSTRAINT "patient_allergies_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patients"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "patient_allergies" ADD CONSTRAINT "patient_allergies_drug_id_fkey" FOREIGN KEY ("drug_id") REFERENCES "drugs"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "drug_interactions" ADD CONSTRAINT "drug_interactions_drug_a_id_fkey" FOREIGN KEY ("drug_a_id") REFERENCES "drugs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "drug_interactions" ADD CONSTRAINT "drug_interactions_drug_b_id_fkey" FOREIGN KEY ("drug_b_id") REFERENCES "drugs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "storage_locations" ADD CONSTRAINT "storage_locations_pharmacy_id_fkey" FOREIGN KEY ("pharmacy_id") REFERENCES "pharmacies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refrigerators" ADD CONSTRAINT "refrigerators_pharmacy_id_fkey" FOREIGN KEY ("pharmacy_id") REFERENCES "pharmacies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refrigerators" ADD CONSTRAINT "refrigerators_storage_location_id_fkey" FOREIGN KEY ("storage_location_id") REFERENCES "storage_locations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "batches" ADD CONSTRAINT "batches_pharmacy_id_fkey" FOREIGN KEY ("pharmacy_id") REFERENCES "pharmacies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "batches" ADD CONSTRAINT "batches_drug_id_fkey" FOREIGN KEY ("drug_id") REFERENCES "drugs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "batches" ADD CONSTRAINT "batches_storage_location_id_fkey" FOREIGN KEY ("storage_location_id") REFERENCES "storage_locations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "batches" ADD CONSTRAINT "batches_refrigerator_id_fkey" FOREIGN KEY ("refrigerator_id") REFERENCES "refrigerators"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_ledger" ADD CONSTRAINT "stock_ledger_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "batches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_ledger" ADD CONSTRAINT "stock_ledger_pharmacy_id_fkey" FOREIGN KEY ("pharmacy_id") REFERENCES "pharmacies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_ledger" ADD CONSTRAINT "stock_ledger_performed_by_user_id_fkey" FOREIGN KEY ("performed_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_ledger" ADD CONSTRAINT "stock_ledger_prescription_id_fkey" FOREIGN KEY ("prescription_id") REFERENCES "prescriptions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_ledger" ADD CONSTRAINT "stock_ledger_reservation_id_fkey" FOREIGN KEY ("reservation_id") REFERENCES "reservations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prescriptions" ADD CONSTRAINT "prescriptions_pharmacy_id_fkey" FOREIGN KEY ("pharmacy_id") REFERENCES "pharmacies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prescriptions" ADD CONSTRAINT "prescriptions_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prescriptions" ADD CONSTRAINT "prescriptions_doctor_id_fkey" FOREIGN KEY ("doctor_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prescriptions" ADD CONSTRAINT "prescriptions_verified_by_id_fkey" FOREIGN KEY ("verified_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prescriptions" ADD CONSTRAINT "prescriptions_controlled_approved_by_id_fkey" FOREIGN KEY ("controlled_approved_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prescriptions" ADD CONSTRAINT "prescriptions_dispensed_by_id_fkey" FOREIGN KEY ("dispensed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prescription_items" ADD CONSTRAINT "prescription_items_prescription_id_fkey" FOREIGN KEY ("prescription_id") REFERENCES "prescriptions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prescription_items" ADD CONSTRAINT "prescription_items_drug_id_fkey" FOREIGN KEY ("drug_id") REFERENCES "drugs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reservations" ADD CONSTRAINT "reservations_prescription_item_id_fkey" FOREIGN KEY ("prescription_item_id") REFERENCES "prescription_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reservations" ADD CONSTRAINT "reservations_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "batches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prescription_status_history" ADD CONSTRAINT "prescription_status_history_prescription_id_fkey" FOREIGN KEY ("prescription_id") REFERENCES "prescriptions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prescription_status_history" ADD CONSTRAINT "prescription_status_history_changed_by_user_id_fkey" FOREIGN KEY ("changed_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pickup_counters" ADD CONSTRAINT "pickup_counters_pharmacy_id_fkey" FOREIGN KEY ("pharmacy_id") REFERENCES "pharmacies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pickup_slots" ADD CONSTRAINT "pickup_slots_counter_id_fkey" FOREIGN KEY ("counter_id") REFERENCES "pickup_counters"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pickup_bookings" ADD CONSTRAINT "pickup_bookings_prescription_id_fkey" FOREIGN KEY ("prescription_id") REFERENCES "prescriptions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pickup_bookings" ADD CONSTRAINT "pickup_bookings_slot_id_fkey" FOREIGN KEY ("slot_id") REFERENCES "pickup_slots"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pickup_bookings" ADD CONSTRAINT "pickup_bookings_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_pharmacy_id_fkey" FOREIGN KEY ("pharmacy_id") REFERENCES "pharmacies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ============================================================================
-- DOMAIN CHECK CONSTRAINTS & PARTIAL UNIQUE INDEXES
-- ============================================================================

-- Inventory non-negative & reservation ceiling invariants
ALTER TABLE "batches"
  ADD CONSTRAINT "batches_quantity_on_hand_non_negative" CHECK ("quantity_on_hand" >= 0),
  ADD CONSTRAINT "batches_quantity_reserved_non_negative" CHECK ("quantity_reserved" >= 0),
  ADD CONSTRAINT "batches_quantity_reserved_lte_on_hand" CHECK ("quantity_reserved" <= "quantity_on_hand");

ALTER TABLE "stock_ledger"
  ADD CONSTRAINT "stock_ledger_quantity_positive" CHECK ("quantity" > 0);

-- Drug catalog constraints
ALTER TABLE "drugs"
  ADD CONSTRAINT "drugs_reorder_level_non_negative" CHECK ("reorder_level" >= 0),
  ADD CONSTRAINT "drugs_unit_price_non_negative" CHECK ("unit_price" >= 0),
  ADD CONSTRAINT "drugs_max_controlled_quantity_positive" CHECK (
    NOT "is_controlled" OR "max_controlled_quantity" IS NULL OR "max_controlled_quantity" > 0
  );

-- Canonical drug interaction ordering prevents self-interactions and symmetric duplicates
ALTER TABLE "drug_interactions"
  ADD CONSTRAINT "drug_interactions_canonical_order" CHECK ("drug_a_id" < "drug_b_id");

-- Refrigerator threshold sanity
ALTER TABLE "refrigerators"
  ADD CONSTRAINT "refrigerators_valid_temp_range" CHECK ("min_temp_celsius" < "max_temp_celsius"),
  ADD CONSTRAINT "refrigerators_max_excursion_positive" CHECK ("max_excursion_minutes" > 0);

-- Prescription, item, and reservation invariants
ALTER TABLE "prescription_items"
  ADD CONSTRAINT "prescription_items_quantity_positive" CHECK ("quantity" > 0);

ALTER TABLE "reservations"
  ADD CONSTRAINT "reservations_quantity_positive" CHECK ("quantity" > 0);

ALTER TABLE "prescriptions"
  ADD CONSTRAINT "prescriptions_controlled_approver_distinct" CHECK (
    "controlled_approved_by_id" IS NULL
    OR "verified_by_id" IS NULL
    OR "controlled_approved_by_id" <> "verified_by_id"
  );

-- Pickup slot capacity invariants
ALTER TABLE "pickup_slots"
  ADD CONSTRAINT "pickup_slots_capacity_positive" CHECK ("capacity" > 0),
  ADD CONSTRAINT "pickup_slots_booked_non_negative" CHECK ("booked" >= 0),
  ADD CONSTRAINT "pickup_slots_booked_lte_capacity" CHECK ("booked" <= "capacity"),
  ADD CONSTRAINT "pickup_slots_valid_time_window" CHECK ("end_time" > "start_time");

-- Facility scoping invariant for pharmacy staff
ALTER TABLE "users"
  ADD CONSTRAINT "users_pharmacy_staff_scoped" CHECK (
    "role" NOT IN ('PHARMACIST', 'PHARMACY_ADMIN') OR "pharmacy_id" IS NOT NULL
  );

-- Only one active pickup booking (CONFIRMED or CHECKED_IN) per prescription
CREATE UNIQUE INDEX "pickup_bookings_one_active_per_prescription_idx"
  ON "pickup_bookings" ("prescription_id")
  WHERE "status" IN ('CONFIRMED', 'CHECKED_IN');
