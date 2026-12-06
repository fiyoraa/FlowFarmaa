-- Analytics performance indexes for Phase 7 waiting-time SLA and dispensed ledger queries
CREATE INDEX "stock_ledger_pharmacy_id_movement_type_created_at_idx"
  ON "stock_ledger"("pharmacy_id", "movement_type", "created_at");

CREATE INDEX "prescriptions_pharmacy_id_status_dispensed_at_idx"
  ON "prescriptions"("pharmacy_id", "status", "dispensed_at");
