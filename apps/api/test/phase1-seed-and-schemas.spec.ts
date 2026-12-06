import mongoose from 'mongoose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildSeedDataset } from '../prisma/seed-data';
import { AuditLogSchema } from '../src/database/schemas/audit-log.schema';
import { ExcursionEventSchema } from '../src/database/schemas/excursion-event.schema';
import { TemperatureLogSchema } from '../src/database/schemas/temperature-log.schema';

describe('Phase 1 Seed Dataset Invariants', () => {
  const fixedNow = new Date('2026-12-07T00:00:00.000Z');
  const dataset = buildSeedDataset(fixedNow);

  it('meets all entity counts required for Phase 1 fictional seed data', () => {
    expect(dataset.pharmacies).toHaveLength(2);
    expect(dataset.drugs.length).toBeGreaterThanOrEqual(25);
    expect(dataset.drugs.filter((d) => d.isControlled).length).toBeGreaterThanOrEqual(3);
    expect(dataset.drugs.filter((d) => d.requiresColdChain).length).toBeGreaterThanOrEqual(4);
    expect(dataset.batches.length).toBeGreaterThanOrEqual(50);
    expect(dataset.refrigerators).toHaveLength(4);
    expect(dataset.pickupCounters).toHaveLength(3);
    expect(dataset.pickupSlots.length).toBe(3 * 7 * 4);
    expect(dataset.patients.length).toBeGreaterThanOrEqual(15);
    expect(dataset.patientAllergies.length).toBeGreaterThanOrEqual(5);

    const roles = new Set(dataset.users.map((u) => u.role));
    expect(roles).toEqual(new Set(['PATIENT', 'DOCTOR', 'PHARMACIST', 'PHARMACY_ADMIN']));
  });

  it('includes near-expiry, expired, and low-stock batch scenarios', () => {
    const expiredBatches = dataset.batches.filter((b) => b.status === 'EXPIRED');
    expect(expiredBatches.length).toBeGreaterThanOrEqual(1);

    const sixtyDaysMs = 60 * 24 * 60 * 60 * 1000;
    const nearExpiryBatches = dataset.batches.filter(
      (b) =>
        b.status === 'AVAILABLE' &&
        b.expiryDate.getTime() > fixedNow.getTime() &&
        b.expiryDate.getTime() - fixedNow.getTime() <= sixtyDaysMs,
    );
    expect(nearExpiryBatches.length).toBeGreaterThanOrEqual(1);

    const lowStockDrugs = dataset.drugs.filter((drug) => {
      const depotAAvailable = dataset.batches
        .filter(
          (b) =>
            b.drugId === drug.id &&
            b.pharmacyId === dataset.pharmacies[0].id &&
            b.status === 'AVAILABLE',
        )
        .reduce((sum, b) => sum + (b.quantityOnHand - b.quantityReserved), 0);
      return depotAAvailable < drug.reorderLevel;
    });
    expect(lowStockDrugs.length).toBeGreaterThanOrEqual(1);
  });

  it('satisfies stock ledger balance, canonical drug interaction, and cold-chain storage invariants', () => {
    for (const batch of dataset.batches) {
      const entries = dataset.stockLedgers.filter((l) => l.batchId === batch.id);
      const sumOnHand = entries.reduce((sum, e) => sum + e.onHandDelta, 0);
      const sumReserved = entries.reduce((sum, e) => sum + e.reservedDelta, 0);
      expect(entries.length).toBeGreaterThanOrEqual(1);
      expect(sumOnHand).toBe(batch.quantityOnHand);
      expect(sumReserved).toBe(batch.quantityReserved);
      expect(batch.quantityReserved).toBeLessThanOrEqual(batch.quantityOnHand);
    }

    for (const interaction of dataset.drugInteractions) {
      expect(interaction.drugAId < interaction.drugBId).toBe(true);
    }

    const coldDrugIds = new Set(dataset.drugs.filter((d) => d.requiresColdChain).map((d) => d.id));
    for (const batch of dataset.batches) {
      if (coldDrugIds.has(batch.drugId)) {
        expect(batch.refrigeratorId).not.toBeNull();
      }
    }
  });
});

describe('Phase 1 MongoDB Mongoose Schemas', () => {
  const testMongoUri =
    process.env.MONGODB_TEST_URI ?? 'mongodb://127.0.0.1:27017/flowfarmaa_phase1_test';
  let connection: mongoose.Connection | undefined;

  beforeAll(async () => {
    connection = await mongoose
      .createConnection(testMongoUri, { serverSelectionTimeoutMS: 3000 })
      .asPromise();
  });

  afterAll(async () => {
    if (connection) {
      await connection.dropDatabase();
      await connection.close();
    }
  });

  it('persists and queries temperature_logs, excursion_events, and audit_logs', async () => {
    if (!connection) {
      throw new Error('MongoDB test connection was not initialized');
    }

    const TempModel = connection.model('TemperatureLog', TemperatureLogSchema);
    const ExcursionModel = connection.model('ExcursionEvent', ExcursionEventSchema);
    const AuditModel = connection.model('AuditLog', AuditLogSchema);

    const temp = await TempModel.create({
      refrigeratorId: '00000008-0000-4000-8000-000000000001',
      pharmacyId: '00000001-0000-4000-8000-000000000001',
      temperatureCelsius: 10.4,
      minSafeCelsius: 2,
      maxSafeCelsius: 8,
      isOutOfRange: true,
      recordedAt: new Date(),
    });
    expect(temp.isOutOfRange).toBe(true);

    const excursion = await ExcursionModel.create({
      refrigeratorId: '00000008-0000-4000-8000-000000000001',
      pharmacyId: '00000001-0000-4000-8000-000000000001',
      status: 'ACTIVE',
      startedAt: new Date(Date.now() - 35 * 60_000),
      detectedAt: new Date(),
      peakTemperatureCelsius: 10.4,
      minTemperatureCelsius: 8.5,
      thresholdMinCelsius: 2,
      thresholdMaxCelsius: 8,
      quarantinedBatchIds: ['00000009-0000-4000-8000-000000000007'],
    });
    expect(excursion.status).toBe('ACTIVE');

    const audit = await AuditModel.create({
      actorUserId: '00000002-0000-4000-8000-000000000001',
      actorRole: 'PHARMACY_ADMIN',
      pharmacyId: '00000001-0000-4000-8000-000000000001',
      action: 'TEST_AUDIT_EVENT',
      entityType: 'Batch',
      entityId: '00000009-0000-4000-8000-000000000007',
      before: { status: 'AVAILABLE' },
      after: { status: 'QUARANTINED' },
    });
    expect(audit.action).toBe('TEST_AUDIT_EVENT');
  });
});
