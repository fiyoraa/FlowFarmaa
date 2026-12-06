import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../database/prisma.service';
import { InventoryService, addUtcDays, startOfUtcDay } from './inventory.service';

@Injectable()
export class InventorySchedulerService {
  private readonly logger = new Logger(InventorySchedulerService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly inventoryService: InventoryService,
    private readonly auditService: AuditService,
  ) {}

  private isCronDisabled(): boolean {
    return process.env.NODE_ENV === 'test';
  }

  @Cron(CronExpression.EVERY_HOUR)
  async handleHourlyBatchAndAlertJobs(): Promise<void> {
    if (this.isCronDisabled()) return;
    const now = new Date();
    await this.flipExpiredBatches(now);
    await this.generateStockAndExpiryAlerts(now);
  }

  @Cron(CronExpression.EVERY_10_MINUTES)
  async handleStaleReadyReservations(): Promise<void> {
    if (this.isCronDisabled()) return;
    await this.releaseStaleReadyReservations(new Date());
  }

  /**
   * Flips AVAILABLE batches whose expiry_date <= today (UTC) to EXPIRED
   * without mutating physical quantities (ledger invariant preserved until disposal).
   */
  async flipExpiredBatches(now: Date = new Date()): Promise<number> {
    const todayUtc = startOfUtcDay(now);
    const expiredCandidates = await this.prisma.batch.findMany({
      where: {
        status: 'AVAILABLE',
        expiryDate: { lte: todayUtc },
      },
      include: {
        drug: { select: { genericName: true } },
      },
    });

    if (expiredCandidates.length === 0) {
      return 0;
    }

    let flippedCount = 0;
    for (const batch of expiredCandidates) {
      const updated = await this.prisma.batch.updateMany({
        where: { id: batch.id, status: 'AVAILABLE' },
        data: { status: 'EXPIRED' },
      });

      if (updated.count === 1) {
        flippedCount += 1;
        await this.createNotificationIfUnread({
          pharmacyId: batch.pharmacyId,
          targetRole: 'PHARMACY_ADMIN',
          type: 'BATCH_EXPIRED',
          title: `Batch ${batch.batchNumber} expired`,
          message: `Batch ${batch.batchNumber} (${batch.drug.genericName}) reached expiry (${batch.expiryDate.toISOString().slice(0, 10)}) and was marked EXPIRED.`,
          relatedEntityType: 'Batch',
          relatedEntityId: batch.id,
        });
      }
    }

    if (flippedCount > 0) {
      this.logger.log(`Marked ${flippedCount} batch(es) as EXPIRED.`);
    }
    return flippedCount;
  }

  /**
   * Business Rule 9: Releases reservations on READY prescriptions that were not dispensed
   * within the pharmacy's configurable readyHoldHours window (default 24h).
   */
  async releaseStaleReadyReservations(now: Date = new Date()): Promise<number> {
    const readyPrescriptions = await this.prisma.prescription.findMany({
      where: {
        status: 'READY',
        readyAt: { not: null },
      },
      include: {
        pharmacy: { select: { readyHoldHours: true } },
        items: {
          include: {
            reservations: {
              where: { status: 'ACTIVE' },
              select: { id: true, expiresAt: true },
            },
          },
        },
      },
    });

    let releasedReservationCount = 0;

    for (const rx of readyPrescriptions) {
      const holdDeadline = rx.readyAt
        ? new Date(rx.readyAt.getTime() + rx.pharmacy.readyHoldHours * 3_600_000)
        : null;

      const activeReservations = rx.items.flatMap((item) => item.reservations);
      const hasTimedOutPrescription =
        holdDeadline !== null && holdDeadline.getTime() <= now.getTime();
      const staleReservations = hasTimedOutPrescription
        ? activeReservations
        : activeReservations.filter((r) => r.expiresAt && r.expiresAt.getTime() <= now.getTime());

      if (!hasTimedOutPrescription && staleReservations.length === 0) {
        continue;
      }

      await this.prisma.$transaction(async (tx) => {
        for (const reservation of staleReservations) {
          await this.inventoryService.releaseReservation(
            {
              reservationId: reservation.id,
              pharmacyId: rx.pharmacyId,
              prescriptionId: rx.id,
              reason: 'Auto-released after READY hold window elapsed',
              now,
            },
            tx,
          );
          releasedReservationCount += 1;
        }

        if (hasTimedOutPrescription) {
          await tx.prescription.updateMany({
            where: { id: rx.id, status: 'READY' },
            data: { status: 'EXPIRED' },
          });

          await tx.prescriptionStatusHistory.create({
            data: {
              prescriptionId: rx.id,
              fromStatus: 'READY',
              toStatus: 'EXPIRED',
              changedByUserId: null,
              reason: 'Uncollected within READY reservation hold window',
            },
          });

          await this.createNotificationIfUnread(
            {
              pharmacyId: rx.pharmacyId,
              targetRole: 'PHARMACIST',
              type: 'SYSTEM',
              title: `Prescription ${rx.prescriptionNumber} expired`,
              message: `Prescription ${rx.prescriptionNumber} was not dispensed within ${rx.pharmacy.readyHoldHours} hours; stock reservations were released.`,
              relatedEntityType: 'Prescription',
              relatedEntityId: rx.id,
            },
            tx,
          );
        }
      });

      if (hasTimedOutPrescription) {
        await this.auditService.log({
          actorUserId: null,
          actorRole: 'SYSTEM',
          pharmacyId: rx.pharmacyId,
          action: 'PRESCRIPTION_READY_HOLD_EXPIRED',
          entityType: 'Prescription',
          entityId: rx.id,
          before: { status: 'READY' },
          after: { status: 'EXPIRED', releasedReservationCount: staleReservations.length },
        });
      }
    }

    return releasedReservationCount;
  }

  /**
   * Business Rule 10: Generates LOW_STOCK alerts when available stock falls below
   * reorder_level, and NEAR_EXPIRY alerts for AVAILABLE batches expiring within 60 days.
   */
  async generateStockAndExpiryAlerts(
    now: Date = new Date(),
  ): Promise<{ lowStockAlerts: number; nearExpiryAlerts: number }> {
    const todayUtc = startOfUtcDay(now);
    const nearExpiryHorizon = addUtcDays(todayUtc, 60);

    const pharmacies = await this.prisma.pharmacy.findMany({
      where: { isActive: true },
      select: { id: true, name: true },
    });
    const activeDrugs = await this.prisma.drug.findMany({
      where: { isActive: true },
      select: { id: true, genericName: true, reorderLevel: true },
    });

    let lowStockAlerts = 0;
    let nearExpiryAlerts = 0;

    for (const pharmacy of pharmacies) {
      const batches = await this.prisma.batch.findMany({
        where: {
          pharmacyId: pharmacy.id,
          status: 'AVAILABLE',
          expiryDate: { gt: todayUtc },
        },
        include: {
          drug: { select: { genericName: true } },
        },
      });

      // Near-expiry alerts (<= 60 days)
      for (const batch of batches) {
        if (batch.expiryDate.getTime() <= nearExpiryHorizon.getTime()) {
          const created = await this.createNotificationIfUnread({
            pharmacyId: pharmacy.id,
            targetRole: 'PHARMACY_ADMIN',
            type: 'NEAR_EXPIRY',
            title: `Batch ${batch.batchNumber} nearing expiry`,
            message: `Batch ${batch.batchNumber} (${batch.drug.genericName}) expires on ${batch.expiryDate.toISOString().slice(0, 10)} (within 60 days).`,
            relatedEntityType: 'Batch',
            relatedEntityId: batch.id,
          });
          if (created) nearExpiryAlerts += 1;
        }
      }

      // Low-stock alerts for stocked drugs in this pharmacy
      for (const drug of activeDrugs) {
        const drugBatches = batches.filter((b) => b.drugId === drug.id);
        if (drugBatches.length === 0) continue;

        const available = drugBatches.reduce(
          (sum, b) => sum + (b.quantityOnHand - b.quantityReserved),
          0,
        );

        if (available < drug.reorderLevel) {
          const created = await this.createNotificationIfUnread({
            pharmacyId: pharmacy.id,
            targetRole: 'PHARMACY_ADMIN',
            type: 'LOW_STOCK',
            title: `Low stock: ${drug.genericName}`,
            message: `Available stock for ${drug.genericName} in ${pharmacy.name} is ${available} (reorder level: ${drug.reorderLevel}).`,
            relatedEntityType: 'Drug',
            relatedEntityId: `${pharmacy.id}:${drug.id}`,
          });
          if (created) lowStockAlerts += 1;
        }
      }
    }

    return { lowStockAlerts, nearExpiryAlerts };
  }

  private async createNotificationIfUnread(
    input: {
      pharmacyId: string;
      targetRole: 'PHARMACIST' | 'PHARMACY_ADMIN';
      type: 'LOW_STOCK' | 'NEAR_EXPIRY' | 'BATCH_EXPIRED' | 'SYSTEM';
      title: string;
      message: string;
      relatedEntityType: string;
      relatedEntityId: string;
    },
    client: Pick<PrismaService, 'notification'> = this.prisma,
  ): Promise<boolean> {
    const existing = await client.notification.findFirst({
      where: {
        pharmacyId: input.pharmacyId,
        type: input.type,
        relatedEntityId: input.relatedEntityId,
        isRead: false,
      },
      select: { id: true },
    });

    if (existing) {
      return false;
    }

    await client.notification.create({
      data: {
        pharmacyId: input.pharmacyId,
        targetRole: input.targetRole,
        type: input.type,
        title: input.title,
        message: input.message,
        relatedEntityType: input.relatedEntityType,
        relatedEntityId: input.relatedEntityId,
      },
    });
    return true;
  }
}
