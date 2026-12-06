import { ConflictException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import type { AuditService } from '../src/audit/audit.service';
import { AccessPolicyService } from '../src/auth/access-policy.service';
import type { PrismaService } from '../src/database/prisma.service';
import { InventorySchedulerService } from '../src/inventory/inventory-scheduler.service';
import { InventoryService, addUtcDays } from '../src/inventory/inventory.service';
import { createInMemoryInventoryDb } from './helpers/in-memory-inventory-db';

function createInventoryServices(referenceDate = new Date('2026-12-07T00:00:00.000Z')) {
  const db = createInMemoryInventoryDb(referenceDate);
  const auditMock: Pick<AuditService, 'log'> = {
    log: vi.fn().mockResolvedValue(undefined),
  };
  const accessPolicy = new AccessPolicyService(auditMock as AuditService);
  const inventoryService = new InventoryService(
    db.prisma as unknown as PrismaService,
    accessPolicy,
    auditMock as AuditService,
  );
  const scheduler = new InventorySchedulerService(
    db.prisma as unknown as PrismaService,
    inventoryService,
    auditMock as AuditService,
  );

  return { db, inventoryService, scheduler, auditMock };
}

describe('InventoryService FEFO Reservation & Scheduler Unit Tests', () => {
  const fixedNow = new Date('2026-12-07T00:00:00.000Z');

  it('reserves from a single earliest-expiring eligible batch', async () => {
    const { db, inventoryService } = createInventoryServices(fixedNow);
    const depotAId = db.state.pharmacies[0].id;
    const metformin = db.state.drugs.find((d) => d.sku === 'FF-STD-013')!;
    // Seed has Metformina A1 (55d, qty 60) and A2 (365d, qty 200)
    const earliestBatch = db.state.batches.find(
      (b) => b.pharmacyId === depotAId && b.drugId === metformin.id && b.batchNumber.endsWith('A1'),
    )!;

    const result = await inventoryService.reserve({
      pharmacyId: depotAId,
      drugId: metformin.id,
      quantity: 25,
      prescriptionItemId: randomUUID(),
      now: fixedNow,
    });

    expect(result.totalReserved).toBe(25);
    expect(result.reservations).toHaveLength(1);
    expect(result.reservations[0].batchId).toBe(earliestBatch.id);
    expect(earliestBatch.quantityReserved).toBe(25);
  });

  it('spans multiple batches in FEFO order and skips expired, quarantined, and <30d shelf-life batches', async () => {
    const { db, inventoryService } = createInventoryServices(fixedNow);
    const depotAId = db.state.pharmacies[0].id;
    const amox = db.state.drugs.find((d) => d.sku === 'FF-STD-001')!;

    // Seed Amoxicillina batches in Depot A:
    // - EXP1 (-14d, EXPIRED, qty 30) -> must skip
    // - SHORT (+15d, AVAILABLE, qty 20) -> < 30d min shelf life -> must skip
    // - NEAR (+45d, AVAILABLE, qty 40) -> eligible #1
    // - MAIN (+300d, AVAILABLE, qty 120) -> eligible #2
    // Add a QUARANTINED batch expiring at +35d -> must also skip
    const locAmbient = db.state.storageLocations.find(
      (l) => l.pharmacyId === depotAId && l.locationType === 'AMBIENT_SHELF',
    )!;
    const quarantinedBatchId = randomUUID();
    db.state.batches.push({
      id: quarantinedBatchId,
      pharmacyId: depotAId,
      drugId: amox.id,
      storageLocationId: locAmbient.id,
      refrigeratorId: null,
      batchNumber: 'FF-STD-001-QUAR',
      manufacturedDate: addUtcDays(fixedNow, -100),
      expiryDate: addUtcDays(fixedNow, 35),
      quantityOnHand: 50,
      quantityReserved: 0,
      status: 'QUARANTINED',
      createdAt: fixedNow,
      updatedAt: fixedNow,
    });

    const nearBatch = db.state.batches.find((b) => b.batchNumber === 'FF-STD-001-NEAR')!;
    const mainBatch = db.state.batches.find((b) => b.batchNumber === 'FF-STD-001-MAIN')!;
    const shortBatch = db.state.batches.find((b) => b.batchNumber === 'FF-STD-001-SHORT')!;
    const expBatch = db.state.batches.find((b) => b.batchNumber === 'FF-STD-001-EXP1')!;

    const result = await inventoryService.reserve({
      pharmacyId: depotAId,
      drugId: amox.id,
      quantity: 55, // takes all 40 from NEAR + 15 from MAIN
      prescriptionItemId: randomUUID(),
      now: fixedNow,
    });

    expect(result.totalReserved).toBe(55);
    expect(result.reservations).toEqual([
      { id: expect.any(String), batchId: nearBatch.id, quantity: 40 },
      { id: expect.any(String), batchId: mainBatch.id, quantity: 15 },
    ]);
    expect(nearBatch.quantityReserved).toBe(40);
    expect(mainBatch.quantityReserved).toBe(15);
    expect(shortBatch.quantityReserved).toBe(0);
    expect(expBatch.quantityReserved).toBe(0);
    expect(db.state.batches.find((b) => b.id === quarantinedBatchId)!.quantityReserved).toBe(0);
  });

  it('rejects with INSUFFICIENT_STOCK and reserves nothing when eligible stock is too low', async () => {
    const { db, inventoryService } = createInventoryServices(fixedNow);
    const depotAId = db.state.pharmacies[0].id;
    const salbutamol = db.state.drugs.find((d) => d.sku === 'FF-STD-016')!; // qty 6

    await expect(
      inventoryService.reserve({
        pharmacyId: depotAId,
        drugId: salbutamol.id,
        quantity: 10,
        prescriptionItemId: randomUUID(),
        now: fixedNow,
      }),
    ).rejects.toBeInstanceOf(ConflictException);

    const batch = db.state.batches.find(
      (b) => b.pharmacyId === depotAId && b.drugId === salbutamol.id,
    )!;
    expect(batch.quantityReserved).toBe(0);
  });

  it('flips newly expired batches, releases stale 24h READY reservations, and generates deduplicated alerts', async () => {
    const { db, inventoryService, scheduler } = createInventoryServices(fixedNow);
    const depotAId = db.state.pharmacies[0].id;
    const drug = db.state.drugs.find((d) => d.sku === 'FF-STD-013')!;
    const batch = db.state.batches.find(
      (b) => b.pharmacyId === depotAId && b.drugId === drug.id && b.batchNumber.endsWith('A1'),
    )!;

    // 1. Reserve 10 units for a READY prescription whose readyAt was 25 hours ago
    const rxId = randomUUID();
    const itemId = randomUUID();
    db.state.prescriptions.push({
      id: rxId,
      prescriptionNumber: 'RX-STALE-001',
      pharmacyId: depotAId,
      patientId: db.seed.patients[0].id,
      doctorId: db.seed.users[5].id,
      status: 'READY',
      isCompounded: false,
      readyAt: new Date(fixedNow.getTime() - 25 * 3_600_000),
      expiresAt: addUtcDays(fixedNow, 2),
    });
    db.state.prescriptionItems.push({
      id: itemId,
      prescriptionId: rxId,
      drugId: drug.id,
      quantity: 10,
    });

    await inventoryService.reserve({
      pharmacyId: depotAId,
      drugId: drug.id,
      quantity: 10,
      prescriptionItemId: itemId,
      prescriptionId: rxId,
      now: fixedNow,
    });
    expect(batch.quantityReserved).toBe(10);

    const releasedCount = await scheduler.releaseStaleReadyReservations(fixedNow);
    expect(releasedCount).toBe(1);
    expect(batch.quantityReserved).toBe(0);
    expect(db.state.prescriptions.find((p) => p.id === rxId)!.status).toBe('EXPIRED');

    // 2. Advance clock past SHORT batch expiry (+15d) -> flipExpiredBatches flips it
    const futureDay = addUtcDays(fixedNow, 16);
    const flipped = await scheduler.flipExpiredBatches(futureDay);
    expect(flipped).toBeGreaterThanOrEqual(1);
    const shortBatch = db.state.batches.find((b) => b.batchNumber === 'FF-STD-001-SHORT')!;
    expect(shortBatch.status).toBe('EXPIRED');

    // 3. Alerts job generates LOW_STOCK + NEAR_EXPIRY notifications and deduplicates on second run
    const firstRun = await scheduler.generateStockAndExpiryAlerts(fixedNow);
    expect(firstRun.lowStockAlerts).toBeGreaterThanOrEqual(2);
    expect(firstRun.nearExpiryAlerts).toBeGreaterThanOrEqual(2);

    const secondRun = await scheduler.generateStockAndExpiryAlerts(fixedNow);
    expect(secondRun.lowStockAlerts).toBe(0);
    expect(secondRun.nearExpiryAlerts).toBe(0);
  });
});
