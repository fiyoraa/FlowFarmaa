import { randomUUID } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import type { AuditService } from '../src/audit/audit.service';
import { AccessPolicyService } from '../src/auth/access-policy.service';
import type { AuthenticatedUser } from '../src/auth/auth.types';
import type { PrismaService } from '../src/database/prisma.service';
import { InventoryService, addUtcDays } from '../src/inventory/inventory.service';
import { createInMemoryInventoryDb } from './helpers/in-memory-inventory-db';

function createPrng(seedValue: number): () => number {
  let state = seedValue >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

describe('Stock Ledger Balance Invariant Fuzz Test', () => {
  it('maintains SUM(onHandDelta) == quantityOnHand and SUM(reservedDelta) == quantityReserved across 120 random operations', async () => {
    const fixedNow = new Date('2026-12-07T00:00:00.000Z');
    const db = createInMemoryInventoryDb(fixedNow);
    const auditMock: Pick<AuditService, 'log'> = {
      log: vi.fn().mockResolvedValue(undefined),
    };
    const accessPolicy = new AccessPolicyService(auditMock as AuditService);
    const inventoryService = new InventoryService(
      db.prisma as unknown as PrismaService,
      accessPolicy,
      auditMock as AuditService,
    );

    const depotAId = db.state.pharmacies[0].id;
    const adminUser = db.state.users.find(
      (u) => u.role === 'PHARMACY_ADMIN' && u.pharmacyId === depotAId,
    )!;
    const actor: AuthenticatedUser = {
      sub: adminUser.id,
      email: adminUser.email,
      role: adminUser.role,
      pharmacyId: adminUser.pharmacyId,
      patientId: null,
    };

    const candidateBatches = db.state.batches.filter(
      (b) =>
        b.pharmacyId === depotAId &&
        b.status === 'AVAILABLE' &&
        b.expiryDate.getTime() > addUtcDays(fixedNow, 40).getTime(),
    );
    const trackedBatches = candidateBatches.slice(0, 6);
    const trackedDrugIds = Array.from(new Set(trackedBatches.map((b) => b.drugId)));

    const rng = createPrng(20261207);
    const pick = <T>(arr: T[]): T => arr[Math.floor(rng() * arr.length)];

    for (let step = 0; step < 120; step += 1) {
      const op = Math.floor(rng() * 6);
      try {
        if (op === 0) {
          // Receive stock
          const batch = pick(trackedBatches);
          const qty = 5 + Math.floor(rng() * 25);
          await inventoryService.receiveStock({
            batchId: batch.id,
            pharmacyId: depotAId,
            quantity: qty,
            performedByUserId: actor.sub,
            reason: `Fuzz receive #${step}`,
            now: fixedNow,
          });
        } else if (op === 1) {
          // Reserve stock (FEFO)
          const drugId = pick(trackedDrugIds);
          const qty = 1 + Math.floor(rng() * 15);
          await inventoryService.reserve({
            pharmacyId: depotAId,
            drugId,
            quantity: qty,
            prescriptionItemId: randomUUID(),
            performedByUserId: actor.sub,
            now: fixedNow,
          });
        } else if (op === 2) {
          // Release an active reservation
          const active = db.state.reservations.filter((r) => r.status === 'ACTIVE');
          if (active.length > 0) {
            const target = pick(active);
            await inventoryService.releaseReservation({
              reservationId: target.id,
              actorUserId: actor.sub,
              pharmacyId: depotAId,
              reason: `Fuzz release #${step}`,
              now: fixedNow,
            });
          }
        } else if (op === 3) {
          // Dispense an active reservation
          const active = db.state.reservations.filter((r) => r.status === 'ACTIVE');
          if (active.length > 0) {
            const target = pick(active);
            await inventoryService.dispenseReservation({
              reservationId: target.id,
              actorUserId: actor.sub,
              pharmacyId: depotAId,
              reason: `Fuzz dispense #${step}`,
              now: fixedNow,
            });
          }
        } else if (op === 4) {
          // Adjust batch stock (positive or negative)
          const batch = pick(trackedBatches);
          const delta = Math.floor(rng() * 21) - 10; // -10 .. +10
          await inventoryService.adjustBatchStock(actor, batch.id, {
            delta,
            reason: `Fuzz opname adjust #${step}`,
          });
        } else {
          // Discard batch (expected to fail if reserved > 0 or onHand == 0)
          const batch = pick(trackedBatches);
          await inventoryService.discardBatch(actor, batch.id, {
            reason: `Fuzz discard #${step}`,
          });
        }
      } catch {
        // Expected domain rejections (e.g. INSUFFICIENT_STOCK, ZERO_ADJUSTMENT, ADJUSTMENT_BELOW_RESERVED, BATCH_HAS_ACTIVE_RESERVATIONS)
      }

      // Assert invariant across EVERY batch in the database after EVERY step
      for (const batch of db.state.batches) {
        const entries = db.state.stockLedgers.filter((l) => l.batchId === batch.id);
        const sumOnHand = entries.reduce((sum, e) => sum + e.onHandDelta, 0);
        const sumReserved = entries.reduce((sum, e) => sum + e.reservedDelta, 0);

        expect(batch.quantityOnHand).toBeGreaterThanOrEqual(0);
        expect(batch.quantityReserved).toBeGreaterThanOrEqual(0);
        expect(batch.quantityReserved).toBeLessThanOrEqual(batch.quantityOnHand);
        expect(sumOnHand).toBe(batch.quantityOnHand);
        expect(sumReserved).toBe(batch.quantityReserved);
      }
    }
  });
});
