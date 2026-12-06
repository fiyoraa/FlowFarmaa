import { randomBytes } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import { Types } from 'mongoose';
import { AuditService } from '../audit/audit.service';
import { AccessPolicyService } from '../auth/access-policy.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import { ErrorCodes } from '../common/error-codes';
import { PrismaService } from '../database/prisma.service';
import {
  ExcursionEvent,
  type ExcursionEventDocument,
} from '../database/schemas/excursion-event.schema';
import {
  TemperatureLog,
  type TemperatureLogDocument,
} from '../database/schemas/temperature-log.schema';
import { InventoryService } from '../inventory/inventory.service';
import {
  NotificationsService,
  type CreateNotificationInput,
} from '../notifications/notifications.service';
import { assertPrescriptionTransition } from '../prescriptions/prescription-state-machine';
import {
  CreateRefrigeratorDto,
  CreateRefrigeratorResponseDto,
  ExcursionEventDto,
  ExcursionResolutionAction,
  IngestReadingsDto,
  IngestReadingsResponseDto,
  ListExcursionsQueryDto,
  ListReadingsQueryDto,
  PaginatedExcursionsResponseDto,
  RefrigeratorSummaryDto,
  ResolveExcursionBatchDto,
  TemperatureLogDto,
} from './dto/cold-chain.dto';
import { evaluateExcursionWindow, isTemperatureOutOfRange } from './excursion-detector';
import { hashSensorApiKey, type AuthenticatedRefrigerator } from './guards/sensor-api-key.guard';

interface MongoDuplicateError {
  code?: number;
}

@Injectable()
export class ColdChainService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly inventoryService: InventoryService,
    private readonly notificationsService: NotificationsService,
    private readonly accessPolicy: AccessPolicyService,
    private readonly auditService: AuditService,
    @InjectModel(TemperatureLog.name)
    private readonly temperatureLogModel: Model<TemperatureLogDocument>,
    @InjectModel(ExcursionEvent.name)
    private readonly excursionEventModel: Model<ExcursionEventDocument>,
  ) {}

  private requireStaffPharmacyId(actor: AuthenticatedUser): string {
    if (!actor.pharmacyId) {
      throw new BadRequestException({
        code: 'PHARMACY_CONTEXT_REQUIRED',
        message: 'Staff user is not assigned to a pharmacy depot',
      });
    }
    return actor.pharmacyId;
  }

  async listRefrigerators(actor: AuthenticatedUser): Promise<RefrigeratorSummaryDto[]> {
    const pharmacyId = this.requireStaffPharmacyId(actor);
    await this.accessPolicy.assertPharmacyScope(actor, pharmacyId, {
      entityType: 'Refrigerator',
      entityId: pharmacyId,
    });

    const refrigerators = await this.prisma.refrigerator.findMany({
      where: { pharmacyId },
      orderBy: [{ code: 'asc' }],
    });

    const fridgeIds = refrigerators.map((fridge) => fridge.id);
    const [batches, activeExcursions] = await Promise.all([
      fridgeIds.length > 0
        ? this.prisma.batch.findMany({
            where: { refrigeratorId: { in: fridgeIds } },
            select: { refrigeratorId: true, status: true },
          })
        : Promise.resolve([]),
      fridgeIds.length > 0
        ? this.excursionEventModel
            .find({ refrigeratorId: { $in: fridgeIds }, status: 'ACTIVE' })
            .lean()
        : Promise.resolve([]),
    ]);

    const activeExcursionByFridge = new Map<string, string>();
    for (const excursion of activeExcursions) {
      activeExcursionByFridge.set(excursion.refrigeratorId, excursion._id.toString());
    }

    return refrigerators.map((fridge) => {
      const fridgeBatches = batches.filter((b) => b.refrigeratorId === fridge.id);
      return {
        id: fridge.id,
        pharmacyId: fridge.pharmacyId,
        storageLocationId: fridge.storageLocationId,
        code: fridge.code,
        name: fridge.name,
        minTempCelsius: Number(fridge.minTempCelsius),
        maxTempCelsius: Number(fridge.maxTempCelsius),
        maxExcursionMinutes: fridge.maxExcursionMinutes,
        isActive: fridge.isActive,
        activeBatchCount: fridgeBatches.filter((b) => b.status === 'AVAILABLE').length,
        quarantinedBatchCount: fridgeBatches.filter((b) => b.status === 'QUARANTINED').length,
        activeExcursionId: activeExcursionByFridge.get(fridge.id) ?? null,
        createdAt: fridge.createdAt,
      };
    });
  }

  async createRefrigerator(
    actor: AuthenticatedUser,
    dto: CreateRefrigeratorDto,
  ): Promise<CreateRefrigeratorResponseDto> {
    const pharmacyId = this.requireStaffPharmacyId(actor);
    await this.accessPolicy.assertPharmacyScope(actor, pharmacyId, {
      entityType: 'Refrigerator',
      entityId: dto.code,
    });

    const minTemp = dto.minTempCelsius ?? 2.0;
    const maxTemp = dto.maxTempCelsius ?? 8.0;
    if (minTemp >= maxTemp) {
      throw new BadRequestException({
        code: ErrorCodes.VALIDATION_ERROR,
        message: 'minTempCelsius must be strictly less than maxTempCelsius',
      });
    }

    const normalizedCode = dto.code.trim().toUpperCase();
    const existing = await this.prisma.refrigerator.findFirst({
      where: { code: normalizedCode },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException({
        code: 'REFRIGERATOR_ALREADY_EXISTS',
        message: `Refrigerator "${normalizedCode}" already exists`,
      });
    }

    const rawSensorApiKey = `ff_sensor_${randomBytes(16).toString('hex')}`;
    const sensorApiKeyHash = hashSensorApiKey(rawSensorApiKey);

    const created = await this.prisma.$transaction(async (tx) => {
      const storageLocation = await tx.storageLocation.create({
        data: {
          pharmacyId,
          code: normalizedCode,
          name: `${dto.name.trim()} Compartment`,
          locationType: 'REFRIGERATOR',
        },
      });

      return tx.refrigerator.create({
        data: {
          pharmacyId,
          storageLocationId: storageLocation.id,
          code: normalizedCode,
          name: dto.name.trim(),
          minTempCelsius: minTemp,
          maxTempCelsius: maxTemp,
          maxExcursionMinutes: dto.maxExcursionMinutes ?? 30,
          sensorApiKeyHash,
          isActive: true,
        },
      });
    });

    await this.auditService.log({
      actorUserId: actor.sub,
      actorRole: actor.role,
      pharmacyId,
      action: 'REFRIGERATOR_CREATED',
      entityType: 'Refrigerator',
      entityId: created.id,
      after: {
        code: created.code,
        name: created.name,
        minTempCelsius: Number(created.minTempCelsius),
        maxTempCelsius: Number(created.maxTempCelsius),
        maxExcursionMinutes: created.maxExcursionMinutes,
      },
    });

    return {
      refrigerator: {
        id: created.id,
        pharmacyId: created.pharmacyId,
        storageLocationId: created.storageLocationId,
        code: created.code,
        name: created.name,
        minTempCelsius: Number(created.minTempCelsius),
        maxTempCelsius: Number(created.maxTempCelsius),
        maxExcursionMinutes: created.maxExcursionMinutes,
        isActive: created.isActive,
        activeBatchCount: 0,
        quarantinedBatchCount: 0,
        activeExcursionId: null,
        createdAt: created.createdAt,
      },
      rawSensorApiKey,
    };
  }

  /**
   * Ingests one or more sensor temperature readings into MongoDB, evaluates
   * continuous excursion thresholds, and if triggered executes the atomic
   * PostgreSQL quarantine + FEFO re-allocation + NEEDS_ATTENTION/AT_RISK reaction.
   */
  async ingestReadings(
    refrigerator: AuthenticatedRefrigerator,
    dto: IngestReadingsDto,
  ): Promise<IngestReadingsResponseDto> {
    const now = new Date();
    const rawItems =
      dto.readings && dto.readings.length > 0
        ? dto.readings
        : dto.temperatureCelsius !== undefined
          ? [{ temperatureCelsius: dto.temperatureCelsius, recordedAt: dto.recordedAt }]
          : [];

    if (rawItems.length === 0) {
      throw new BadRequestException({
        code: ErrorCodes.VALIDATION_ERROR,
        message: 'Provide either temperatureCelsius or a non-empty readings array',
      });
    }

    const minSafeCelsius = Number(refrigerator.minTempCelsius);
    const maxSafeCelsius = Number(refrigerator.maxTempCelsius);

    const docsToInsert = rawItems.map((item) => {
      const recordedAt = item.recordedAt ? new Date(item.recordedAt) : now;
      return {
        refrigeratorId: refrigerator.id,
        pharmacyId: refrigerator.pharmacyId,
        temperatureCelsius: item.temperatureCelsius,
        minSafeCelsius,
        maxSafeCelsius,
        isOutOfRange: isTemperatureOutOfRange(
          item.temperatureCelsius,
          minSafeCelsius,
          maxSafeCelsius,
        ),
        recordedAt,
        ingestedAt: now,
      };
    });

    await this.temperatureLogModel.insertMany(docsToInsert, { ordered: true });

    const [recentLogs, existingActive] = await Promise.all([
      this.temperatureLogModel
        .find({ refrigeratorId: refrigerator.id })
        .sort({ recordedAt: -1 })
        .limit(200)
        .lean(),
      this.excursionEventModel.findOne({
        refrigeratorId: refrigerator.id,
        status: 'ACTIVE',
      }),
    ]);

    const evaluation = evaluateExcursionWindow({
      readings: recentLogs.map((log) => ({
        temperatureCelsius: log.temperatureCelsius,
        recordedAt: new Date(log.recordedAt),
      })),
      minSafeCelsius,
      maxSafeCelsius,
      maxExcursionMinutes: refrigerator.maxExcursionMinutes,
      hasActiveExcursion: Boolean(existingActive),
    });

    if (existingActive) {
      if (
        evaluation.isCurrentlyOutOfRange &&
        evaluation.peakTemperatureCelsius !== null &&
        evaluation.minTemperatureCelsius !== null
      ) {
        existingActive.peakTemperatureCelsius = Math.max(
          existingActive.peakTemperatureCelsius,
          evaluation.peakTemperatureCelsius,
        );
        existingActive.minTemperatureCelsius = Math.min(
          existingActive.minTemperatureCelsius,
          evaluation.minTemperatureCelsius,
        );
        await existingActive.save();
      }

      return {
        refrigeratorId: refrigerator.id,
        refrigeratorCode: refrigerator.code,
        ingestedCount: docsToInsert.length,
        excursionTriggered: false,
        activeExcursionId: existingActive._id.toString(),
        isCurrentlyOutOfRange: evaluation.isCurrentlyOutOfRange,
        continuousOutOfRangeMinutes: evaluation.continuousOutOfRangeMinutes,
        quarantinedBatchCount: 0,
        reallocatedReservationCount: 0,
        needsAttentionPrescriptionCount: 0,
      };
    }

    if (!evaluation.shouldTrigger || !evaluation.streakStartedAt) {
      return {
        refrigeratorId: refrigerator.id,
        refrigeratorCode: refrigerator.code,
        ingestedCount: docsToInsert.length,
        excursionTriggered: false,
        activeExcursionId: null,
        isCurrentlyOutOfRange: evaluation.isCurrentlyOutOfRange,
        continuousOutOfRangeMinutes: evaluation.continuousOutOfRangeMinutes,
        quarantinedBatchCount: 0,
        reallocatedReservationCount: 0,
        needsAttentionPrescriptionCount: 0,
      };
    }

    // Reserve an ACTIVE ExcursionEvent first (enforced by Mongo partial unique index).
    let createdExcursion: ExcursionEventDocument;
    try {
      createdExcursion = await this.excursionEventModel.create({
        refrigeratorId: refrigerator.id,
        pharmacyId: refrigerator.pharmacyId,
        status: 'ACTIVE',
        startedAt: evaluation.streakStartedAt,
        detectedAt: now,
        resolvedAt: null,
        peakTemperatureCelsius:
          evaluation.peakTemperatureCelsius ?? docsToInsert[0]!.temperatureCelsius,
        minTemperatureCelsius:
          evaluation.minTemperatureCelsius ?? docsToInsert[0]!.temperatureCelsius,
        thresholdMinCelsius: minSafeCelsius,
        thresholdMaxCelsius: maxSafeCelsius,
        quarantinedBatchIds: [],
        reallocatedReservationCount: 0,
        needsAttentionPrescriptionIds: [],
        resolutions: [],
      });
    } catch (error) {
      const mongoErr = error as MongoDuplicateError;
      if (mongoErr.code === 11000) {
        const concurrentActive = await this.excursionEventModel.findOne({
          refrigeratorId: refrigerator.id,
          status: 'ACTIVE',
        });
        return {
          refrigeratorId: refrigerator.id,
          refrigeratorCode: refrigerator.code,
          ingestedCount: docsToInsert.length,
          excursionTriggered: false,
          activeExcursionId: concurrentActive?._id.toString() ?? null,
          isCurrentlyOutOfRange: evaluation.isCurrentlyOutOfRange,
          continuousOutOfRangeMinutes: evaluation.continuousOutOfRangeMinutes,
          quarantinedBatchCount: 0,
          reallocatedReservationCount: 0,
          needsAttentionPrescriptionCount: 0,
        };
      }
      throw error;
    }

    const excursionId = createdExcursion._id.toString();

    try {
      const pgOutcome = await this.executeExcursionPgReaction({
        refrigerator,
        excursionId,
        peakTemperatureCelsius: createdExcursion.peakTemperatureCelsius,
        minTemperatureCelsius: createdExcursion.minTemperatureCelsius,
        continuousOutOfRangeMinutes: evaluation.continuousOutOfRangeMinutes,
        now,
      });

      createdExcursion.quarantinedBatchIds = pgOutcome.quarantinedBatchIds;
      createdExcursion.reallocatedReservationCount = pgOutcome.reallocatedReservationCount;
      createdExcursion.needsAttentionPrescriptionIds = pgOutcome.needsAttentionPrescriptionIds;
      await createdExcursion.save();

      await this.auditService.log({
        actorUserId: null,
        actorRole: 'SYSTEM',
        pharmacyId: refrigerator.pharmacyId,
        action: 'COLD_CHAIN_EXCURSION_TRIGGERED',
        entityType: 'ExcursionEvent',
        entityId: excursionId,
        after: {
          refrigeratorId: refrigerator.id,
          refrigeratorCode: refrigerator.code,
          quarantinedBatchIds: pgOutcome.quarantinedBatchIds,
          reallocatedReservationCount: pgOutcome.reallocatedReservationCount,
          needsAttentionPrescriptionIds: pgOutcome.needsAttentionPrescriptionIds,
        },
        metadata: {
          peakTemperatureCelsius: createdExcursion.peakTemperatureCelsius,
          minTemperatureCelsius: createdExcursion.minTemperatureCelsius,
          continuousOutOfRangeMinutes: evaluation.continuousOutOfRangeMinutes,
        },
      });

      return {
        refrigeratorId: refrigerator.id,
        refrigeratorCode: refrigerator.code,
        ingestedCount: docsToInsert.length,
        excursionTriggered: true,
        activeExcursionId: excursionId,
        isCurrentlyOutOfRange: evaluation.isCurrentlyOutOfRange,
        continuousOutOfRangeMinutes: evaluation.continuousOutOfRangeMinutes,
        quarantinedBatchCount: pgOutcome.quarantinedBatchIds.length,
        reallocatedReservationCount: pgOutcome.reallocatedReservationCount,
        needsAttentionPrescriptionCount: pgOutcome.needsAttentionPrescriptionIds.length,
      };
    } catch (error) {
      // Compensating cleanup: avoid an orphan ACTIVE Mongo excursion if Postgres rolled back
      await this.excursionEventModel
        .deleteOne({ _id: createdExcursion._id })
        .catch(() => undefined);
      throw error;
    }
  }

  /**
   * Executes the single atomic PostgreSQL transaction for a newly detected excursion:
   * 1) Quarantine all AVAILABLE batches inside the refrigerator.
   * 2) Release ACTIVE reservations pointing to those batches & attempt FEFO re-allocation.
   * 3) Escalate unfulfillable prescriptions to NEEDS_ATTENTION and flag pickup bookings AT_RISK.
   * 4) Create in-app notifications for pharmacists, admin, and affected patients.
   */
  private async executeExcursionPgReaction(params: {
    refrigerator: AuthenticatedRefrigerator;
    excursionId: string;
    peakTemperatureCelsius: number;
    minTemperatureCelsius: number;
    continuousOutOfRangeMinutes: number;
    now: Date;
  }): Promise<{
    quarantinedBatchIds: string[];
    reallocatedReservationCount: number;
    needsAttentionPrescriptionIds: string[];
  }> {
    const { refrigerator, excursionId, now } = params;

    return this.prisma.$transaction(async (tx) => {
      const quarantinedBatches = await this.inventoryService.quarantineBatchesInRefrigerator(
        tx,
        refrigerator.id,
      );
      const quarantinedBatchIds = quarantinedBatches.map((batch) => batch.id);

      const affectedReservations = await tx.reservation.findMany({
        where: {
          status: 'ACTIVE',
          batch: {
            refrigeratorId: refrigerator.id,
          },
        },
        include: {
          prescriptionItem: {
            select: {
              id: true,
              drugId: true,
              prescriptionId: true,
              prescription: {
                select: {
                  id: true,
                  prescriptionNumber: true,
                  pharmacyId: true,
                  status: true,
                  expiresAt: true,
                  patient: {
                    select: {
                      userId: true,
                    },
                  },
                },
              },
            },
          },
        },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      });

      const reservationsByPrescription = new Map<string, typeof affectedReservations>();
      for (const res of affectedReservations) {
        const rxId = res.prescriptionItem.prescriptionId;
        const list = reservationsByPrescription.get(rxId) ?? [];
        list.push(res);
        reservationsByPrescription.set(rxId, list);
      }

      let reallocatedReservationCount = 0;
      const needsAttentionPrescriptions: Array<{
        id: string;
        prescriptionNumber: string;
        patientUserId: string | null;
      }> = [];
      const atRiskBookings: Array<{
        id: string;
        bookingCode: string;
        patientUserId: string | null;
      }> = [];

      for (const [rxId, rxAffectedReservations] of reservationsByPrescription.entries()) {
        const rx = rxAffectedReservations[0]!.prescriptionItem.prescription;

        // Release each compromised reservation so stock can be cleanly quarantined/re-evaluated
        const neededByItem = new Map<
          string,
          { drugId: string; quantity: number; expiresAt: Date | null }
        >();
        for (const res of rxAffectedReservations) {
          await this.inventoryService.releaseReservation(
            {
              reservationId: res.id,
              actorUserId: null,
              pharmacyId: refrigerator.pharmacyId,
              prescriptionId: rxId,
              excursionEventId: excursionId,
              reason: `Cold-chain excursion on ${refrigerator.code}`,
              now,
            },
            tx,
          );

          const prev = neededByItem.get(res.prescriptionItemId);
          if (prev) {
            prev.quantity += res.quantity;
            if (!prev.expiresAt && res.expiresAt) {
              prev.expiresAt = res.expiresAt;
            }
          } else {
            neededByItem.set(res.prescriptionItemId, {
              drugId: res.prescriptionItem.drugId,
              quantity: res.quantity,
              expiresAt: res.expiresAt ?? null,
            });
          }
        }

        const canTransitionToNeedsAttention =
          rx.status === 'VERIFIED' || rx.status === 'PREPARING' || rx.status === 'READY';

        if (!canTransitionToNeedsAttention) {
          continue;
        }

        const replacementReservationIds: string[] = [];
        let reallocatedAllItems = true;

        for (const [prescriptionItemId, need] of neededByItem.entries()) {
          try {
            const reserveResult = await this.inventoryService.reserve(
              {
                pharmacyId: rx.pharmacyId,
                drugId: need.drugId,
                quantity: need.quantity,
                prescriptionItemId,
                prescriptionId: rx.id,
                performedByUserId: null,
                expiresAt: need.expiresAt,
                excursionEventId: excursionId,
                reason: `Cold-chain FEFO re-allocation from ${refrigerator.code}`,
                now,
              },
              tx,
            );
            for (const createdRes of reserveResult.reservations) {
              replacementReservationIds.push(createdRes.id);
            }
          } catch (error) {
            if (error instanceof ConflictException) {
              reallocatedAllItems = false;
              break;
            }
            throw error;
          }
        }

        if (reallocatedAllItems) {
          reallocatedReservationCount += replacementReservationIds.length;
          continue;
        }

        // Re-allocation failed for at least one item -> release partial replacement + any
        // remaining ACTIVE reservations on this prescription before escalating to NEEDS_ATTENTION.
        const remainingActive = await tx.reservation.findMany({
          where: {
            prescriptionItem: { prescriptionId: rx.id },
            status: 'ACTIVE',
          },
          select: { id: true },
        });

        for (const leftover of remainingActive) {
          await this.inventoryService.releaseReservation(
            {
              reservationId: leftover.id,
              actorUserId: null,
              pharmacyId: rx.pharmacyId,
              prescriptionId: rx.id,
              excursionEventId: excursionId,
              reason: `Released after cold-chain re-allocation failure (${refrigerator.code})`,
              now,
            },
            tx,
          );
        }

        assertPrescriptionTransition(rx.status, 'NEEDS_ATTENTION');

        await tx.prescription.update({
          where: { id: rx.id },
          data: {
            status: 'NEEDS_ATTENTION',
            updatedAt: now,
          },
        });

        await tx.prescriptionStatusHistory.create({
          data: {
            prescriptionId: rx.id,
            fromStatus: rx.status,
            toStatus: 'NEEDS_ATTENTION',
            changedByUserId: null,
            reason: `Cold-chain excursion in ${refrigerator.code}; insufficient healthy backup stock`,
            changedAt: now,
          },
        });

        needsAttentionPrescriptions.push({
          id: rx.id,
          prescriptionNumber: rx.prescriptionNumber,
          patientUserId: rx.patient.userId,
        });

        const impactedBookings = await tx.pickupBooking.findMany({
          where: {
            prescriptionId: rx.id,
            status: { in: ['CONFIRMED', 'CHECKED_IN'] },
          },
          select: { id: true, bookingCode: true },
        });

        if (impactedBookings.length > 0) {
          await tx.pickupBooking.updateMany({
            where: {
              id: { in: impactedBookings.map((b) => b.id) },
            },
            data: {
              isAtRisk: true,
              atRiskReason: `Cold-chain excursion in ${refrigerator.code} affected prescription stock`,
            },
          });

          for (const booking of impactedBookings) {
            atRiskBookings.push({
              id: booking.id,
              bookingCode: booking.bookingCode,
              patientUserId: rx.patient.userId,
            });
          }
        }
      }

      const staffUsers = await tx.user.findMany({
        where: {
          pharmacyId: refrigerator.pharmacyId,
          role: { in: ['PHARMACIST', 'PHARMACY_ADMIN'] },
          isActive: true,
        },
        select: { id: true, role: true },
      });

      const notificationInputs: CreateNotificationInput[] = [];

      const staffSummaryMessage =
        `Refrigerator ${refrigerator.code} exceeded ${Number(refrigerator.minTempCelsius)}-${Number(refrigerator.maxTempCelsius)}°C ` +
        `for ${params.continuousOutOfRangeMinutes} min (peak ${params.peakTemperatureCelsius}°C). ` +
        `Quarantined batches: ${quarantinedBatchIds.length}. Re-allocated reservations: ${reallocatedReservationCount}. ` +
        `Prescriptions needing attention: ${needsAttentionPrescriptions.length}.`;

      for (const staff of staffUsers) {
        notificationInputs.push({
          userId: staff.id,
          pharmacyId: refrigerator.pharmacyId,
          targetRole: staff.role,
          type: 'COLD_CHAIN_EXCURSION',
          title: `Cold-chain excursion detected in ${refrigerator.code}`,
          message: staffSummaryMessage,
          relatedEntityType: 'ExcursionEvent',
          relatedEntityId: excursionId,
        });
      }

      for (const rxInfo of needsAttentionPrescriptions) {
        if (rxInfo.patientUserId) {
          notificationInputs.push({
            userId: rxInfo.patientUserId,
            pharmacyId: refrigerator.pharmacyId,
            targetRole: 'PATIENT',
            type: 'PRESCRIPTION_NEEDS_ATTENTION',
            title: `Prescription ${rxInfo.prescriptionNumber} requires pharmacy review`,
            message:
              'A cold-chain temperature alert temporarily paused stock for your prescription. Our pharmacists are reviewing replacement inventory.',
            relatedEntityType: 'Prescription',
            relatedEntityId: rxInfo.id,
          });
        }
      }

      for (const bookingInfo of atRiskBookings) {
        if (bookingInfo.patientUserId) {
          notificationInputs.push({
            userId: bookingInfo.patientUserId,
            pharmacyId: refrigerator.pharmacyId,
            targetRole: 'PATIENT',
            type: 'PICKUP_AT_RISK',
            title: `Pickup booking ${bookingInfo.bookingCode} is at risk`,
            message:
              'Your scheduled pharmacy pickup is pending cold-chain stock re-verification. Please watch for updates before traveling.',
            relatedEntityType: 'PickupBooking',
            relatedEntityId: bookingInfo.id,
          });
        }
      }

      await this.notificationsService.createManyTx(tx, notificationInputs);

      return {
        quarantinedBatchIds,
        reallocatedReservationCount,
        needsAttentionPrescriptionIds: needsAttentionPrescriptions.map((r) => r.id),
      };
    });
  }

  async listReadings(
    actor: AuthenticatedUser,
    refrigeratorId: string,
    query: ListReadingsQueryDto,
  ): Promise<TemperatureLogDto[]> {
    const refrigerator = await this.prisma.refrigerator.findUnique({
      where: { id: refrigeratorId },
      select: { id: true, pharmacyId: true },
    });

    if (!refrigerator) {
      throw new NotFoundException({
        code: ErrorCodes.REFRIGERATOR_NOT_FOUND,
        message: 'Refrigerator not found',
      });
    }

    await this.accessPolicy.assertPharmacyScope(actor, refrigerator.pharmacyId, {
      entityType: 'Refrigerator',
      entityId: refrigerator.id,
    });

    const filter: Record<string, unknown> = {
      refrigeratorId: refrigerator.id,
    };
    if (query.outOfRangeOnly) {
      filter.isOutOfRange = true;
    }
    if (query.from || query.to) {
      filter.recordedAt = {
        ...(query.from ? { $gte: new Date(query.from) } : {}),
        ...(query.to ? { $lte: new Date(query.to) } : {}),
      };
    }

    const logs = await this.temperatureLogModel
      .find(filter)
      .sort({ recordedAt: -1 })
      .limit(query.limit)
      .lean();

    return logs.map((log) => ({
      id: log._id.toString(),
      refrigeratorId: log.refrigeratorId,
      pharmacyId: log.pharmacyId,
      temperatureCelsius: log.temperatureCelsius,
      minSafeCelsius: log.minSafeCelsius,
      maxSafeCelsius: log.maxSafeCelsius,
      isOutOfRange: log.isOutOfRange,
      recordedAt: new Date(log.recordedAt),
      ingestedAt: new Date(log.ingestedAt),
    }));
  }

  async listExcursions(
    actor: AuthenticatedUser,
    query: ListExcursionsQueryDto,
  ): Promise<PaginatedExcursionsResponseDto> {
    const pharmacyId = this.requireStaffPharmacyId(actor);
    await this.accessPolicy.assertPharmacyScope(actor, pharmacyId, {
      entityType: 'ExcursionEvent',
      entityId: pharmacyId,
    });

    const filter: Record<string, unknown> = { pharmacyId };
    if (query.status) {
      filter.status = query.status;
    }
    if (query.refrigeratorId) {
      filter.refrigeratorId = query.refrigeratorId;
    }

    const skip = (query.page - 1) * query.limit;
    const [events, total] = await Promise.all([
      this.excursionEventModel
        .find(filter)
        .sort({ detectedAt: -1 })
        .skip(skip)
        .limit(query.limit)
        .lean(),
      this.excursionEventModel.countDocuments(filter),
    ]);

    const fridgeIds = [...new Set(events.map((e) => e.refrigeratorId))];
    const fridges =
      fridgeIds.length > 0
        ? await this.prisma.refrigerator.findMany({
            where: { id: { in: fridgeIds } },
            select: { id: true, code: true },
          })
        : [];
    const codeById = new Map(fridges.map((f) => [f.id, f.code]));

    return {
      items: events.map((event) => ({
        id: event._id.toString(),
        refrigeratorId: event.refrigeratorId,
        refrigeratorCode: codeById.get(event.refrigeratorId) ?? null,
        pharmacyId: event.pharmacyId,
        status: event.status,
        startedAt: new Date(event.startedAt),
        detectedAt: new Date(event.detectedAt),
        resolvedAt: event.resolvedAt ? new Date(event.resolvedAt) : null,
        peakTemperatureCelsius: event.peakTemperatureCelsius,
        minTemperatureCelsius: event.minTemperatureCelsius,
        thresholdMinCelsius: event.thresholdMinCelsius,
        thresholdMaxCelsius: event.thresholdMaxCelsius,
        quarantinedBatchIds: event.quarantinedBatchIds,
        reallocatedReservationCount: event.reallocatedReservationCount,
        needsAttentionPrescriptionIds: event.needsAttentionPrescriptionIds,
        resolutions: event.resolutions.map((res) => ({
          batchId: res.batchId,
          action: res.action,
          reason: res.reason,
          resolvedByUserId: res.resolvedByUserId,
          resolvedAt: new Date(res.resolvedAt),
        })),
      })),
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
      },
    };
  }

  async getExcursionById(
    actor: AuthenticatedUser,
    excursionId: string,
  ): Promise<ExcursionEventDto> {
    if (!Types.ObjectId.isValid(excursionId)) {
      throw new NotFoundException({
        code: ErrorCodes.EXCURSION_NOT_FOUND,
        message: 'Excursion event not found',
      });
    }

    const event = await this.excursionEventModel.findById(excursionId).lean();
    if (!event) {
      throw new NotFoundException({
        code: ErrorCodes.EXCURSION_NOT_FOUND,
        message: 'Excursion event not found',
      });
    }

    await this.accessPolicy.assertPharmacyScope(actor, event.pharmacyId, {
      entityType: 'ExcursionEvent',
      entityId: excursionId,
    });

    const fridge = await this.prisma.refrigerator.findUnique({
      where: { id: event.refrigeratorId },
      select: { code: true },
    });

    return {
      id: event._id.toString(),
      refrigeratorId: event.refrigeratorId,
      refrigeratorCode: fridge?.code ?? null,
      pharmacyId: event.pharmacyId,
      status: event.status,
      startedAt: new Date(event.startedAt),
      detectedAt: new Date(event.detectedAt),
      resolvedAt: event.resolvedAt ? new Date(event.resolvedAt) : null,
      peakTemperatureCelsius: event.peakTemperatureCelsius,
      minTemperatureCelsius: event.minTemperatureCelsius,
      thresholdMinCelsius: event.thresholdMinCelsius,
      thresholdMaxCelsius: event.thresholdMaxCelsius,
      quarantinedBatchIds: event.quarantinedBatchIds,
      reallocatedReservationCount: event.reallocatedReservationCount,
      needsAttentionPrescriptionIds: event.needsAttentionPrescriptionIds,
      resolutions: event.resolutions.map((res) => ({
        batchId: res.batchId,
        action: res.action,
        reason: res.reason,
        resolvedByUserId: res.resolvedByUserId,
        resolvedAt: new Date(res.resolvedAt),
      })),
    };
  }

  async resolveExcursionBatch(
    actor: AuthenticatedUser,
    excursionId: string,
    batchId: string,
    dto: ResolveExcursionBatchDto,
  ): Promise<ExcursionEventDto> {
    if (!Types.ObjectId.isValid(excursionId)) {
      throw new NotFoundException({
        code: ErrorCodes.EXCURSION_NOT_FOUND,
        message: 'Excursion event not found',
      });
    }

    const excursion = await this.excursionEventModel.findById(excursionId);
    if (!excursion) {
      throw new NotFoundException({
        code: ErrorCodes.EXCURSION_NOT_FOUND,
        message: 'Excursion event not found',
      });
    }

    await this.accessPolicy.assertPharmacyScope(actor, excursion.pharmacyId, {
      entityType: 'ExcursionEvent',
      entityId: excursionId,
    });

    if (!excursion.quarantinedBatchIds.includes(batchId)) {
      throw new BadRequestException({
        code: ErrorCodes.BATCH_NOT_IN_EXCURSION,
        message: 'Batch is not part of this excursion event',
      });
    }

    if (excursion.resolutions.some((r) => r.batchId === batchId)) {
      throw new ConflictException({
        code: ErrorCodes.BATCH_ALREADY_RESOLVED,
        message: 'Batch has already been resolved for this excursion',
      });
    }

    if (dto.action === ExcursionResolutionAction.DISCARD) {
      await this.inventoryService.discardBatch(actor, batchId, {
        reason: dto.reason,
        excursionEventId: excursionId,
      });
    } else {
      await this.inventoryService.releaseQuarantinedBatch(actor, batchId, {
        reason: dto.reason,
        excursionEventId: excursionId,
      });
    }

    const now = new Date();
    excursion.resolutions.push({
      batchId,
      action: dto.action,
      reason: dto.reason.trim(),
      resolvedByUserId: actor.sub,
      resolvedAt: now,
    });

    const resolvedIds = new Set(excursion.resolutions.map((r) => r.batchId));
    const allResolved = excursion.quarantinedBatchIds.every((id) => resolvedIds.has(id));
    if (allResolved) {
      excursion.status = 'RESOLVED';
      excursion.resolvedAt = now;
    }

    await excursion.save();

    await this.auditService.log({
      actorUserId: actor.sub,
      actorRole: actor.role,
      pharmacyId: excursion.pharmacyId,
      action: 'EXCURSION_BATCH_RESOLVED',
      entityType: 'ExcursionEvent',
      entityId: excursionId,
      after: {
        batchId,
        resolutionAction: dto.action,
        excursionStatus: excursion.status,
      },
      metadata: { reason: dto.reason.trim() },
    });

    return this.getExcursionById(actor, excursionId);
  }
}
