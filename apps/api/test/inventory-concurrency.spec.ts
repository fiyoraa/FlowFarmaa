import { ConflictException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import type { AuditService } from '../src/audit/audit.service';
import { AccessPolicyService } from '../src/auth/access-policy.service';
import type { PrismaService } from '../src/database/prisma.service';
import { InventoryService, addUtcDays } from '../src/inventory/inventory.service';
import { createInMemoryInventoryDb } from './helpers/in-memory-inventory-db';

describe('InventoryService FEFO Concurrency (30 parallel x 5 units against stock 100)', () => {
  const fixedNow = new Date('2026-12-07T00:00:00.000Z');
  const rounds = Array.from({ length: 10 }, (_, idx) => idx + 1);

  it.each(rounds)(
    'round %i: produces exactly 20 successes and 10 INSUFFICIENT_STOCK errors with consistent ledger sums',
    async () => {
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

      // Isolate a dedicated drug with exact stock = 100 split across 2 FEFO batches (40 + 60)
      const depotAId = db.state.pharmacies[0].id;
      const locAmbient = db.state.storageLocations.find(
        (l) => l.pharmacyId === depotAId && l.locationType === 'AMBIENT_SHELF',
      )!;
      const testDrug = db.state.drugs.find((d) => d.sku === 'FF-STD-002')!;

      // Clear existing seed batches/ledger for this drug in Depot A
      for (let i = db.state.batches.length - 1; i >= 0; i -= 1) {
        if (db.state.batches[i].drugId === testDrug.id) {
          const removedId = db.state.batches[i].id;
          db.state.batches.splice(i, 1);
          for (let j = db.state.stockLedgers.length - 1; j >= 0; j -= 1) {
            if (db.state.stockLedgers[j].batchId === removedId) {
              db.state.stockLedgers.splice(j, 1);
            }
          }
        }
      }

      const batch1Id = randomUUID();
      const batch2Id = randomUUID();
      db.state.batches.push(
        {
          id: batch1Id,
          pharmacyId: depotAId,
          drugId: testDrug.id,
          storageLocationId: locAmbient.id,
          refrigeratorId: null,
          batchNumber: 'CONC-BATCH-1',
          manufacturedDate: addUtcDays(fixedNow, -30),
          expiryDate: addUtcDays(fixedNow, 90),
          quantityOnHand: 0,
          quantityReserved: 0,
          status: 'AVAILABLE',
          createdAt: fixedNow,
          updatedAt: fixedNow,
        },
        {
          id: batch2Id,
          pharmacyId: depotAId,
          drugId: testDrug.id,
          storageLocationId: locAmbient.id,
          refrigeratorId: null,
          batchNumber: 'CONC-BATCH-2',
          manufacturedDate: addUtcDays(fixedNow, -30),
          expiryDate: addUtcDays(fixedNow, 180),
          quantityOnHand: 0,
          quantityReserved: 0,
          status: 'AVAILABLE',
          createdAt: fixedNow,
          updatedAt: fixedNow,
        },
      );

      await inventoryService.receiveStock({
        batchId: batch1Id,
        pharmacyId: depotAId,
        quantity: 40,
        reason: 'Concurrency setup batch 1',
        now: fixedNow,
      });
      await inventoryService.receiveStock({
        batchId: batch2Id,
        pharmacyId: depotAId,
        quantity: 60,
        reason: 'Concurrency setup batch 2',
        now: fixedNow,
      });

      const results = await Promise.allSettled(
        Array.from({ length: 30 }, () =>
          inventoryService.reserve({
            pharmacyId: depotAId,
            drugId: testDrug.id,
            quantity: 5,
            prescriptionItemId: randomUUID(),
            now: fixedNow,
          }),
        ),
      );

      const fulfilled = results.filter((r) => r.status === 'fulfilled');
      const rejected = results.filter((r) => r.status === 'rejected');

      expect(fulfilled).toHaveLength(20);
      expect(rejected).toHaveLength(10);

      for (const failure of rejected) {
        expect(failure.reason).toBeInstanceOf(ConflictException);
        const errResponse = (failure.reason as ConflictException).getResponse() as { code: string };
        expect(errResponse.code).toBe('INSUFFICIENT_STOCK');
      }

      const b1 = db.state.batches.find((b) => b.id === batch1Id)!;
      const b2 = db.state.batches.find((b) => b.id === batch2Id)!;

      expect(b1.quantityOnHand).toBe(40);
      expect(b1.quantityReserved).toBe(40);
      expect(b2.quantityOnHand).toBe(60);
      expect(b2.quantityReserved).toBe(60);

      // Ledger invariant for both batches
      for (const batch of [b1, b2]) {
        const entries = db.state.stockLedgers.filter((l) => l.batchId === batch.id);
        const sumOnHand = entries.reduce((sum, e) => sum + e.onHandDelta, 0);
        const sumReserved = entries.reduce((sum, e) => sum + e.reservedDelta, 0);
        expect(sumOnHand).toBe(batch.quantityOnHand);
        expect(sumReserved).toBe(batch.quantityReserved);
      }
    },
  );
});
