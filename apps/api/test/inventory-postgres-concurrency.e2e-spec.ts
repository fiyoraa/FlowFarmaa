import { ConflictException } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AuditService } from '../src/audit/audit.service';
import { AccessPolicyService } from '../src/auth/access-policy.service';
import type { AuthenticatedUser } from '../src/auth/auth.types';
import type { PrismaService } from '../src/database/prisma.service';
import { InventoryService, addUtcDays } from '../src/inventory/inventory.service';
import { PickupService } from '../src/pickup/pickup.service';

async function canReachPostgres(): Promise<boolean> {
  if (!process.env.DATABASE_URL) {
    return false;
  }
  const probe = new PrismaClient();
  try {
    await probe.$queryRaw`SELECT 1`;
    return true;
  } catch {
    return false;
  } finally {
    await probe.$disconnect().catch(() => undefined);
  }
}

describe('InventoryService Live PostgreSQL FEFO Concurrency (30 parallel x 5 against stock 100)', () => {
  let prisma: PrismaClient | undefined;
  let inventoryService: InventoryService | undefined;
  let pgAvailable = false;

  beforeAll(async () => {
    pgAvailable = await canReachPostgres();
    if (!pgAvailable) return;

    prisma = new PrismaClient();
    const auditMock = {
      log: async () => undefined,
    } as unknown as AuditService;
    const accessPolicy = new AccessPolicyService(auditMock);
    inventoryService = new InventoryService(
      prisma as unknown as PrismaService,
      accessPolicy,
      auditMock,
    );
  });

  afterAll(async () => {
    if (prisma) {
      await prisma.$disconnect();
    }
  });

  const rounds = Array.from({ length: 10 }, (_, idx) => idx + 1);

  it.each(rounds)(
    'PostgreSQL round %i: 30 parallel reservations x 5 against stock 100 -> 20 succeed, 10 INSUFFICIENT_STOCK',
    async (round) => {
      if (!pgAvailable || !prisma || !inventoryService) {
        return;
      }

      const pharmacy = await prisma.pharmacy.findFirst({ where: { code: 'DEPOT-A' } });
      const doctor = await prisma.user.findFirst({ where: { role: 'DOCTOR' } });
      const patient = await prisma.patient.findFirst();
      const storage = await prisma.storageLocation.findFirst({
        where: { pharmacyId: pharmacy?.id, locationType: 'AMBIENT_SHELF' },
      });

      if (!pharmacy || !doctor || !patient || !storage) {
        throw new Error('Seeded reference records missing in PostgreSQL before concurrency test');
      }

      const now = new Date();
      const isolatedDrug = await prisma.drug.create({
        data: {
          sku: `CONC-PG-${round}-${randomUUID().slice(0, 6)}`,
          genericName: `Concurrency Test Drug ${round}-${randomUUID().slice(0, 6)}`,
          form: 'TABLET',
          strength: '10 mg',
          unit: 'tablet',
          drugClass: 'TEST_CONCURRENCY',
          isControlled: false,
          requiresColdChain: false,
          reorderLevel: 10,
          unitPrice: '1000.00',
        },
      });

      const batch1 = await prisma.batch.create({
        data: {
          pharmacyId: pharmacy.id,
          drugId: isolatedDrug.id,
          storageLocationId: storage.id,
          batchNumber: `PG-B1-${round}`,
          expiryDate: addUtcDays(now, 90),
          quantityOnHand: 0,
          quantityReserved: 0,
          status: 'AVAILABLE',
        },
      });

      const batch2 = await prisma.batch.create({
        data: {
          pharmacyId: pharmacy.id,
          drugId: isolatedDrug.id,
          storageLocationId: storage.id,
          batchNumber: `PG-B2-${round}`,
          expiryDate: addUtcDays(now, 180),
          quantityOnHand: 0,
          quantityReserved: 0,
          status: 'AVAILABLE',
        },
      });

      await inventoryService.receiveStock({
        batchId: batch1.id,
        pharmacyId: pharmacy.id,
        quantity: 40,
        reason: 'PG concurrency test batch 1',
        now,
      });
      await inventoryService.receiveStock({
        batchId: batch2.id,
        pharmacyId: pharmacy.id,
        quantity: 60,
        reason: 'PG concurrency test batch 2',
        now,
      });

      const rx = await prisma.prescription.create({
        data: {
          prescriptionNumber: `RX-CONC-${round}-${randomUUID().slice(0, 8)}`,
          pharmacyId: pharmacy.id,
          patientId: patient.id,
          doctorId: doctor.id,
          status: 'SUBMITTED',
          expiresAt: addUtcDays(now, 3),
        },
      });

      const items = await Promise.all(
        Array.from({ length: 30 }, () =>
          prisma!.prescriptionItem.create({
            data: {
              prescriptionId: rx.id,
              drugId: isolatedDrug.id,
              dose: '10 mg',
              frequency: '1x daily',
              quantity: 5,
              instructions: 'Concurrency test item',
            },
          }),
        ),
      );

      try {
        const results = await Promise.allSettled(
          items.map((item) =>
            inventoryService!.reserve({
              pharmacyId: pharmacy.id,
              drugId: isolatedDrug.id,
              quantity: 5,
              prescriptionItemId: item.id,
              prescriptionId: rx.id,
              now,
            }),
          ),
        );

        const fulfilled = results.filter((r) => r.status === 'fulfilled');
        const rejected = results.filter((r) => r.status === 'rejected');

        expect(fulfilled).toHaveLength(20);
        expect(rejected).toHaveLength(10);

        for (const fail of rejected) {
          expect(fail.reason).toBeInstanceOf(ConflictException);
          const payload = (fail.reason as ConflictException).getResponse() as { code: string };
          expect(payload.code).toBe('INSUFFICIENT_STOCK');
        }

        const updatedBatches = await prisma.batch.findMany({
          where: { id: { in: [batch1.id, batch2.id] } },
        });
        for (const b of updatedBatches) {
          expect(b.quantityReserved).toBe(b.quantityOnHand);
          const sums = await prisma.stockLedger.aggregate({
            where: { batchId: b.id },
            _sum: { onHandDelta: true, reservedDelta: true },
          });
          expect(sums._sum.onHandDelta).toBe(b.quantityOnHand);
          expect(sums._sum.reservedDelta).toBe(b.quantityReserved);
        }
      } finally {
        await prisma.stockLedger.deleteMany({
          where: { batchId: { in: [batch1.id, batch2.id] } },
        });
        await prisma.reservation.deleteMany({
          where: { batchId: { in: [batch1.id, batch2.id] } },
        });
        await prisma.prescription.delete({ where: { id: rx.id } });
        await prisma.batch.deleteMany({ where: { id: { in: [batch1.id, batch2.id] } } });
        await prisma.drug.delete({ where: { id: isolatedDrug.id } });
      }
    },
  );

  it('PostgreSQL pickup concurrency: 50 parallel bookings on a slot with capacity 10 yield 10 successes', async () => {
    if (!pgAvailable || !prisma) {
      return;
    }

    const auditMock = { log: async () => undefined } as unknown as AuditService;
    const accessPolicy = new AccessPolicyService(auditMock);
    const pickupService = new PickupService(
      prisma as unknown as PrismaService,
      accessPolicy,
      auditMock,
    );

    const pharmacy = await prisma.pharmacy.findFirst({ where: { code: 'DEPOT-A' } });
    const doctor = await prisma.user.findFirst({ where: { role: 'DOCTOR' } });
    const counter = await prisma.pickupCounter.findFirst({ where: { pharmacyId: pharmacy?.id } });
    if (!pharmacy || !doctor || !counter) {
      throw new Error('Seeded pickup counter or pharmacy missing in PostgreSQL');
    }

    const slotStart = new Date(Date.now() + 20 * 86_400_000);
    const slotEnd = new Date(slotStart.getTime() + 3_600_000);
    const slot = await prisma.pickupSlot.create({
      data: {
        counterId: counter.id,
        slotDate: addUtcDays(slotStart, 0),
        startTime: slotStart,
        endTime: slotEnd,
        capacity: 10,
        booked: 0,
      },
    });

    const createdPatientIds: string[] = [];
    const createdRxIds: string[] = [];
    const actors: AuthenticatedUser[] = [];

    try {
      for (let i = 0; i < 50; i += 1) {
        const patient = await prisma.patient.create({
          data: {
            medicalRecordNumber: `MRN-PG-CONC-${i}-${randomUUID().slice(0, 6)}`,
            fullName: `PG Conc Patient ${i}`,
            dateOfBirth: new Date('1990-01-01T00:00:00.000Z'),
          },
        });
        const rx = await prisma.prescription.create({
          data: {
            prescriptionNumber: `RX-PG-PKP-${i}-${randomUUID().slice(0, 6)}`,
            pharmacyId: pharmacy.id,
            patientId: patient.id,
            doctorId: doctor.id,
            status: 'READY',
            readyAt: new Date(),
            expiresAt: addUtcDays(new Date(), 3),
          },
        });
        createdPatientIds.push(patient.id);
        createdRxIds.push(rx.id);
        actors.push({
          sub: patient.id,
          email: `pg.conc.${i}@flowfarmaa.test`,
          role: 'PATIENT',
          pharmacyId: null,
          patientId: patient.id,
        });
      }

      const results = await Promise.allSettled(
        actors.map((actor, idx) =>
          pickupService.createBooking(actor, {
            prescriptionId: createdRxIds[idx],
            slotId: slot.id,
          }),
        ),
      );

      const fulfilled = results.filter((r) => r.status === 'fulfilled');
      const rejected = results.filter((r) => r.status === 'rejected');

      expect(fulfilled).toHaveLength(10);
      expect(rejected).toHaveLength(40);
      for (const fail of rejected) {
        expect(fail.reason).toBeInstanceOf(ConflictException);
        const body = (fail.reason as ConflictException).getResponse() as { code: string };
        expect(body.code).toBe('SLOT_FULL');
      }

      const freshSlot = await prisma.pickupSlot.findUnique({ where: { id: slot.id } });
      expect(freshSlot?.booked).toBe(10);
    } finally {
      await prisma.pickupBooking.deleteMany({ where: { slotId: slot.id } });
      await prisma.pickupSlot.delete({ where: { id: slot.id } });
      await prisma.prescription.deleteMany({ where: { id: { in: createdRxIds } } });
      await prisma.patient.deleteMany({ where: { id: { in: createdPatientIds } } });
    }
  });
});
