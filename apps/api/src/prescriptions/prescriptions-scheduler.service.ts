import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { Prisma } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../database/prisma.service';
import { InventoryService } from '../inventory/inventory.service';

@Injectable()
export class PrescriptionsSchedulerService {
  private readonly logger = new Logger(PrescriptionsSchedulerService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly inventoryService: InventoryService,
    private readonly auditService: AuditService,
  ) {}

  @Cron(CronExpression.EVERY_10_MINUTES)
  async handleCron(): Promise<void> {
    if (process.env.NODE_ENV === 'test') return;
    await this.expireStalePrescriptions(new Date());
  }

  /**
   * Business Rule 2: Prescriptions not dispensed within the configurable validity window
   * (default 3 days) transition to EXPIRED and release all active stock reservations.
   */
  async expireStalePrescriptions(now: Date = new Date()): Promise<number> {
    const candidates = await this.prisma.prescription.findMany({
      where: {
        status: { in: ['SUBMITTED', 'VERIFIED', 'PREPARING', 'READY', 'NEEDS_ATTENTION'] },
        expiresAt: { lte: now },
      },
      include: {
        items: {
          include: {
            reservations: {
              where: { status: 'ACTIVE' },
              select: { id: true, batchId: true },
            },
          },
        },
      },
    });

    let expiredCount = 0;

    for (const rx of candidates) {
      await this.prisma.$transaction(async (tx) => {
        const updated = await tx.prescription.updateMany({
          where: { id: rx.id, status: rx.status },
          data: { status: 'EXPIRED' },
        });
        if (updated.count !== 1) return;

        const activeReservations = rx.items
          .flatMap((i) => i.reservations)
          .sort((a, b) => a.batchId.localeCompare(b.batchId));

        for (const res of activeReservations) {
          await this.inventoryService.releaseReservation(
            {
              reservationId: res.id,
              pharmacyId: rx.pharmacyId,
              prescriptionId: rx.id,
              reason: 'Prescription validity window expired',
              now,
            },
            tx,
          );
        }

        const activeBooking = await tx.pickupBooking.findFirst({
          where: { prescriptionId: rx.id, status: 'CONFIRMED' },
        });
        if (activeBooking) {
          await tx.pickupBooking.updateMany({
            where: { id: activeBooking.id, status: 'CONFIRMED' },
            data: {
              status: 'CANCELLED',
              cancelledAt: now,
              cancelReason: 'Prescription validity window expired',
            },
          });
          await tx.$executeRaw(Prisma.sql`
            UPDATE pickup_slots
            SET booked = booked - 1, updated_at = NOW()
            WHERE id = ${activeBooking.slotId}::uuid AND booked > 0
          `);
        }

        await tx.prescriptionStatusHistory.create({
          data: {
            prescriptionId: rx.id,
            fromStatus: rx.status,
            toStatus: 'EXPIRED',
            changedByUserId: null,
            reason: 'Prescription validity period elapsed',
          },
        });

        expiredCount += 1;
      });

      await this.auditService.log({
        actorUserId: null,
        actorRole: 'SYSTEM',
        pharmacyId: rx.pharmacyId,
        action: 'PRESCRIPTION_EXPIRED',
        entityType: 'Prescription',
        entityId: rx.id,
        before: { status: rx.status },
        after: { status: 'EXPIRED' },
      });
    }

    if (expiredCount > 0) {
      this.logger.log(`Expired ${expiredCount} stale prescription(s).`);
    }
    return expiredCount;
  }
}
