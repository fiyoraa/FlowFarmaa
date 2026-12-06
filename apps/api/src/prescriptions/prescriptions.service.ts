import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  PrescriptionStatus,
  Prisma,
  type Drug,
  type DrugInteraction,
  type PatientAllergy,
} from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { AuditService } from '../audit/audit.service';
import { AccessPolicyService } from '../auth/access-policy.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import { ErrorCodes } from '../common/error-codes';
import { PrismaService } from '../database/prisma.service';
import { InventoryService, addUtcDays } from '../inventory/inventory.service';
import type { CreatePrescriptionDto } from './dto/create-prescription.dto';
import type {
  CancelPrescriptionDto,
  ListPrescriptionsQueryDto,
  RejectPrescriptionDto,
  VerifyPrescriptionDto,
} from './dto/prescription-actions.dto';
import type {
  AllergyConflictWarningDto,
  DrugInteractionWarningDto,
  ItemStockCheckDto,
  PaginatedPrescriptionsResponseDto,
  PrescriptionDetailDto,
  SafetyCheckResponseDto,
  VerificationResultDto,
} from './dto/prescription-detail.dto';
import { assertPrescriptionTransition } from './prescription-state-machine';

@Injectable()
export class PrescriptionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly accessPolicy: AccessPolicyService,
    private readonly inventoryService: InventoryService,
    private readonly auditService: AuditService,
  ) {}

  private generatePrescriptionNumber(now: Date): string {
    const datePart = now.toISOString().slice(0, 10).replace(/-/g, '');
    const suffix = randomUUID().slice(0, 6).toUpperCase();
    return `RX-${datePart}-${suffix}`;
  }

  private assertControlledQuantityCaps(
    items: Array<{
      quantity: number;
      drug: Pick<Drug, 'id' | 'genericName' | 'isControlled' | 'maxControlledQuantity'>;
    }>,
  ): void {
    for (const item of items) {
      if (
        item.drug.isControlled &&
        item.drug.maxControlledQuantity !== null &&
        item.quantity > item.drug.maxControlledQuantity
      ) {
        throw new UnprocessableEntityException({
          code: ErrorCodes.CONTROLLED_DRUG_LIMIT_EXCEEDED,
          message: `Controlled drug "${item.drug.genericName}" quantity (${item.quantity}) exceeds maximum allowed (${item.drug.maxControlledQuantity})`,
        });
      }
    }
  }

  async create(
    actor: AuthenticatedUser,
    dto: CreatePrescriptionDto,
  ): Promise<PrescriptionDetailDto> {
    const uniqueDrugIds = Array.from(new Set(dto.items.map((item) => item.drugId)));
    if (uniqueDrugIds.length !== dto.items.length) {
      throw new BadRequestException({
        code: ErrorCodes.VALIDATION_ERROR,
        message: 'Prescription cannot contain duplicate drug items',
      });
    }

    const pharmacy = await this.prisma.pharmacy.findUnique({
      where: { id: dto.pharmacyId },
    });
    if (!pharmacy || !pharmacy.isActive) {
      throw new NotFoundException({
        code: 'PHARMACY_NOT_FOUND',
        message: 'Active pharmacy depot not found',
      });
    }

    const patient = await this.prisma.patient.findUnique({
      where: { id: dto.patientId },
      select: { id: true },
    });
    if (!patient) {
      throw new NotFoundException({
        code: 'PATIENT_NOT_FOUND',
        message: 'Patient not found',
      });
    }

    const drugs = await this.prisma.drug.findMany({
      where: { id: { in: uniqueDrugIds }, isActive: true },
    });
    if (drugs.length !== uniqueDrugIds.length) {
      throw new NotFoundException({
        code: 'DRUG_NOT_FOUND',
        message: 'One or more prescribed drugs were not found or are inactive',
      });
    }

    const drugMap = new Map(drugs.map((d) => [d.id, d]));
    this.assertControlledQuantityCaps(
      dto.items.map((item) => ({
        quantity: item.quantity,
        drug: drugMap.get(item.drugId)!,
      })),
    );

    const now = new Date();
    const expiresAt = new Date(now.getTime() + pharmacy.prescriptionValidityDays * 86_400_000);
    const prescriptionNumber = this.generatePrescriptionNumber(now);

    const createdId = await this.prisma.$transaction(async (tx) => {
      const rx = await tx.prescription.create({
        data: {
          prescriptionNumber,
          pharmacyId: pharmacy.id,
          patientId: patient.id,
          doctorId: actor.sub,
          status: 'SUBMITTED',
          isCompounded: dto.isCompounded ?? false,
          clinicalNotes: dto.clinicalNotes?.trim() || null,
          submittedAt: now,
          expiresAt,
        },
      });

      for (const item of dto.items) {
        await tx.prescriptionItem.create({
          data: {
            prescriptionId: rx.id,
            drugId: item.drugId,
            dose: item.dose.trim(),
            frequency: item.frequency.trim(),
            quantity: item.quantity,
            instructions: item.instructions.trim(),
          },
        });
      }

      await tx.prescriptionStatusHistory.create({
        data: {
          prescriptionId: rx.id,
          fromStatus: null,
          toStatus: 'SUBMITTED',
          changedByUserId: actor.sub,
          reason: 'Doctor submitted e-prescription',
        },
      });

      return rx.id;
    });

    const detail = await this.findByIdForActor(createdId, actor);
    await this.auditService.log({
      actorUserId: actor.sub,
      actorRole: actor.role,
      pharmacyId: pharmacy.id,
      action: 'PRESCRIPTION_SUBMITTED',
      entityType: 'Prescription',
      entityId: detail.id,
      after: {
        prescriptionNumber: detail.prescriptionNumber,
        patientId: detail.patientId,
        isCompounded: detail.isCompounded,
        itemCount: detail.items.length,
      },
    });

    return detail;
  }

  async listForActor(
    actor: AuthenticatedUser,
    query: ListPrescriptionsQueryDto,
  ): Promise<PaginatedPrescriptionsResponseDto> {
    const where: Prisma.PrescriptionWhereInput = {};

    if (actor.role === 'PATIENT') {
      if (!actor.patientId) {
        return {
          items: [],
          meta: { page: query.page, limit: query.limit, total: 0, totalPages: 1 },
        };
      }
      where.patientId = actor.patientId;
    } else if (actor.role === 'DOCTOR') {
      where.doctorId = actor.sub;
    } else {
      if (!actor.pharmacyId) {
        return {
          items: [],
          meta: { page: query.page, limit: query.limit, total: 0, totalPages: 1 },
        };
      }
      where.pharmacyId = actor.pharmacyId;
    }

    if (query.status) {
      where.status = query.status;
    }
    if (query.isCompounded !== undefined) {
      where.isCompounded = query.isCompounded;
    }

    const skip = (query.page - 1) * query.limit;
    const [prescriptions, total] = await Promise.all([
      this.prisma.prescription.findMany({
        where,
        include: this.detailInclude,
        orderBy: [{ submittedAt: 'desc' }, { id: 'desc' }],
        skip,
        take: query.limit,
      }),
      this.prisma.prescription.count({ where }),
    ]);

    return {
      items: prescriptions.map((rx) => this.toDetailDto(rx)),
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
      },
    };
  }

  async findByIdForActor(id: string, actor: AuthenticatedUser): Promise<PrescriptionDetailDto> {
    const prescription = await this.prisma.prescription.findUnique({
      where: { id },
      include: this.detailInclude,
    });

    if (!prescription) {
      throw new NotFoundException({
        code: 'PRESCRIPTION_NOT_FOUND',
        message: 'Prescription not found',
      });
    }

    await this.accessPolicy.assertPrescriptionReadAccess(actor, prescription);
    return this.toDetailDto(prescription);
  }

  async previewSafetyAndStock(
    actor: AuthenticatedUser,
    prescriptionId: string,
  ): Promise<SafetyCheckResponseDto> {
    const rx = await this.loadPrescriptionForStaffAction(prescriptionId, actor);
    const safety = await this.evaluateSafety(rx);
    const stockChecks = await this.evaluateStockAvailability(rx);

    return {
      prescriptionId: rx.id,
      allergyConflicts: safety.allergyConflicts,
      interactions: safety.interactions,
      requiresOverride: safety.requiresOverride,
      hasControlledDrugs: rx.items.some((item) => item.drug.isControlled),
      stockChecks,
    };
  }

  async verify(
    actor: AuthenticatedUser,
    prescriptionId: string,
    dto: VerifyPrescriptionDto,
  ): Promise<VerificationResultDto> {
    const rx = await this.loadPrescriptionForStaffAction(prescriptionId, actor);
    assertPrescriptionTransition(rx.status, 'VERIFIED');
    this.assertControlledQuantityCaps(rx.items);

    const safety = await this.evaluateSafety(rx);
    const overrideReason = dto.overrideReason?.trim() || null;

    if (safety.allergyConflicts.length > 0 && !overrideReason) {
      const names = safety.allergyConflicts.map((c) => `${c.drugName} (${c.allergen})`).join(', ');
      throw new ConflictException({
        code: ErrorCodes.ALLERGY_CONFLICT,
        message: `Patient allergy conflict detected for ${names}. Provide an overrideReason to proceed.`,
      });
    }

    const majorInteractions = safety.interactions.filter((i) => i.severity === 'MAJOR');
    if (majorInteractions.length > 0 && !overrideReason) {
      const pairs = majorInteractions.map((i) => `${i.drugAName} + ${i.drugBName}`).join(', ');
      throw new ConflictException({
        code: ErrorCodes.INTERACTION_BLOCKED,
        message: `MAJOR drug interaction detected (${pairs}). Provide an overrideReason to proceed.`,
      });
    }

    const now = new Date();
    const overrideApplied = safety.requiresOverride && Boolean(overrideReason);

    await this.prisma.$transaction(async (tx) => {
      // Optimistic status guard prevents concurrent double-verification of the same prescription
      const statusUpdated = await tx.prescription.updateMany({
        where: { id: rx.id, status: rx.status },
        data: {
          status: 'VERIFIED',
          verifiedById: actor.sub,
          verifiedAt: now,
          controlledApprovedById: null,
          safetyOverrideReason: overrideApplied ? overrideReason : rx.safetyOverrideReason,
        },
      });

      if (statusUpdated.count !== 1) {
        throw new ConflictException({
          code: ErrorCodes.INVALID_TRANSITION,
          message: 'Prescription status changed concurrently; refresh and try again',
        });
      }

      // If re-verifying from NEEDS_ATTENTION, release any stale ACTIVE reservations & clear AT_RISK flag
      if (rx.status === 'NEEDS_ATTENTION') {
        const existingReservations = await tx.reservation.findMany({
          where: {
            prescriptionItemId: { in: rx.items.map((item) => item.id) },
            status: 'ACTIVE',
          },
          select: { id: true },
        });
        for (const res of existingReservations) {
          await this.inventoryService.releaseReservation(
            {
              reservationId: res.id,
              actorUserId: actor.sub,
              pharmacyId: rx.pharmacyId,
              prescriptionId: rx.id,
              reason: 'Released during pharmacist re-verification from NEEDS_ATTENTION',
              now,
            },
            tx,
          );
        }

        await tx.pickupBooking.updateMany({
          where: {
            prescriptionId: rx.id,
            status: { in: ['CONFIRMED', 'CHECKED_IN'] },
            isAtRisk: true,
          },
          data: {
            isAtRisk: false,
            atRiskReason: null,
          },
        });
      }

      // Deterministic drugId lock ordering prevents cross-item deadlocks across concurrent verifications
      const sortedItems = [...rx.items].sort((a, b) => a.drugId.localeCompare(b.drugId));
      for (const item of sortedItems) {
        try {
          await this.inventoryService.reserve(
            {
              pharmacyId: rx.pharmacyId,
              drugId: item.drugId,
              quantity: item.quantity,
              prescriptionItemId: item.id,
              prescriptionId: rx.id,
              performedByUserId: actor.sub,
              reason: `Reserved on verification of ${rx.prescriptionNumber}`,
              now,
            },
            tx,
          );
        } catch (error) {
          if (error instanceof ConflictException) {
            const resp = error.getResponse() as { code?: string; message?: string };
            if (resp.code === ErrorCodes.INSUFFICIENT_STOCK) {
              throw new ConflictException({
                code: ErrorCodes.INSUFFICIENT_STOCK,
                message:
                  `Insufficient FEFO stock for ${item.drug.genericName} (${item.drug.strength}): requested ${item.quantity}. ${resp.message ?? ''}`.trim(),
              });
            }
          }
          throw error;
        }
      }

      await tx.prescriptionStatusHistory.create({
        data: {
          prescriptionId: rx.id,
          fromStatus: rx.status,
          toStatus: 'VERIFIED',
          changedByUserId: actor.sub,
          reason: overrideApplied
            ? `Verified with safety override: ${overrideReason}`
            : 'Pharmacist verified safety checks and reserved FEFO stock',
        },
      });
    });

    const detail = await this.findByIdForActor(rx.id, actor);
    await this.auditService.log({
      actorUserId: actor.sub,
      actorRole: actor.role,
      pharmacyId: rx.pharmacyId,
      action: overrideApplied ? 'PRESCRIPTION_VERIFIED_WITH_OVERRIDE' : 'PRESCRIPTION_VERIFIED',
      entityType: 'Prescription',
      entityId: rx.id,
      before: { status: rx.status },
      after: {
        status: 'VERIFIED',
        verifiedById: actor.sub,
        safetyOverrideReason: overrideApplied ? overrideReason : null,
      },
      metadata: {
        allergyConflicts: safety.allergyConflicts.length,
        interactions: safety.interactions.map((i) => ({
          pair: `${i.drugAName}+${i.drugBName}`,
          severity: i.severity,
        })),
      },
    });

    return {
      prescription: detail,
      warnings: safety.interactions.filter((i) => i.severity !== 'MAJOR'),
      overrideApplied,
    };
  }

  async reject(
    actor: AuthenticatedUser,
    prescriptionId: string,
    dto: RejectPrescriptionDto,
  ): Promise<PrescriptionDetailDto> {
    const rx = await this.loadPrescriptionForStaffAction(prescriptionId, actor);
    assertPrescriptionTransition(rx.status, 'REJECTED');

    const reason = dto.reason.trim();
    await this.prisma.$transaction(async (tx) => {
      const updated = await tx.prescription.updateMany({
        where: { id: rx.id, status: rx.status },
        data: {
          status: 'REJECTED',
          rejectionReason: reason,
        },
      });
      if (updated.count !== 1) {
        throw new ConflictException({
          code: ErrorCodes.INVALID_TRANSITION,
          message: 'Prescription status changed concurrently',
        });
      }

      await tx.prescriptionStatusHistory.create({
        data: {
          prescriptionId: rx.id,
          fromStatus: rx.status,
          toStatus: 'REJECTED',
          changedByUserId: actor.sub,
          reason,
        },
      });
    });

    const detail = await this.findByIdForActor(rx.id, actor);
    await this.auditService.log({
      actorUserId: actor.sub,
      actorRole: actor.role,
      pharmacyId: rx.pharmacyId,
      action: 'PRESCRIPTION_REJECTED',
      entityType: 'Prescription',
      entityId: rx.id,
      before: { status: rx.status },
      after: { status: 'REJECTED', rejectionReason: reason },
    });

    return detail;
  }

  async cancel(
    actor: AuthenticatedUser,
    prescriptionId: string,
    dto: CancelPrescriptionDto,
  ): Promise<PrescriptionDetailDto> {
    const rx = await this.prisma.prescription.findUnique({
      where: { id: prescriptionId },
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

    if (!rx) {
      throw new NotFoundException({
        code: 'PRESCRIPTION_NOT_FOUND',
        message: 'Prescription not found',
      });
    }

    if (rx.doctorId !== actor.sub) {
      throw new ForbiddenException({
        code: ErrorCodes.RESOURCE_ACCESS_DENIED,
        message: 'Doctors can only cancel prescriptions they authored',
      });
    }

    assertPrescriptionTransition(rx.status, 'CANCELLED');
    const reason = dto.reason?.trim() || 'Cancelled by prescribing doctor';
    const now = new Date();

    await this.prisma.$transaction(async (tx) => {
      const updated = await tx.prescription.updateMany({
        where: { id: rx.id, status: rx.status },
        data: { status: 'CANCELLED' },
      });
      if (updated.count !== 1) {
        throw new ConflictException({
          code: ErrorCodes.INVALID_TRANSITION,
          message: 'Prescription status changed concurrently',
        });
      }

      const activeReservations = rx.items
        .flatMap((i) => i.reservations)
        .sort((a, b) => a.batchId.localeCompare(b.batchId));

      for (const res of activeReservations) {
        await this.inventoryService.releaseReservation(
          {
            reservationId: res.id,
            actorUserId: actor.sub,
            pharmacyId: rx.pharmacyId,
            prescriptionId: rx.id,
            reason,
            now,
          },
          tx,
        );
      }

      const activeBooking = await tx.pickupBooking.findFirst({
        where: { prescriptionId: rx.id, status: { in: ['CONFIRMED', 'CHECKED_IN'] } },
      });
      if (activeBooking) {
        await tx.pickupBooking.update({
          where: { id: activeBooking.id },
          data: {
            status: 'CANCELLED',
            cancelledAt: now,
            cancelReason: reason,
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
          toStatus: 'CANCELLED',
          changedByUserId: actor.sub,
          reason,
        },
      });
    });

    const detail = await this.findByIdForActor(rx.id, actor);
    await this.auditService.log({
      actorUserId: actor.sub,
      actorRole: actor.role,
      pharmacyId: rx.pharmacyId,
      action: 'PRESCRIPTION_CANCELLED',
      entityType: 'Prescription',
      entityId: rx.id,
      before: { status: rx.status },
      after: { status: 'CANCELLED', reason },
    });

    return detail;
  }

  async markPreparing(
    actor: AuthenticatedUser,
    prescriptionId: string,
  ): Promise<PrescriptionDetailDto> {
    const rx = await this.loadPrescriptionForStaffAction(prescriptionId, actor);
    assertPrescriptionTransition(rx.status, 'PREPARING');

    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      const updated = await tx.prescription.updateMany({
        where: { id: rx.id, status: 'VERIFIED' },
        data: { status: 'PREPARING', preparingAt: now },
      });
      if (updated.count !== 1) {
        throw new ConflictException({
          code: ErrorCodes.INVALID_TRANSITION,
          message: 'Prescription status changed concurrently',
        });
      }

      await tx.prescriptionStatusHistory.create({
        data: {
          prescriptionId: rx.id,
          fromStatus: 'VERIFIED',
          toStatus: 'PREPARING',
          changedByUserId: actor.sub,
          reason: 'Pharmacist started preparation',
        },
      });
    });

    const detail = await this.findByIdForActor(rx.id, actor);
    await this.auditService.log({
      actorUserId: actor.sub,
      actorRole: actor.role,
      pharmacyId: rx.pharmacyId,
      action: 'PRESCRIPTION_PREPARING',
      entityType: 'Prescription',
      entityId: rx.id,
      before: { status: 'VERIFIED' },
      after: { status: 'PREPARING' },
    });

    return detail;
  }

  async markReady(
    actor: AuthenticatedUser,
    prescriptionId: string,
  ): Promise<PrescriptionDetailDto> {
    const rx = await this.loadPrescriptionForStaffAction(prescriptionId, actor);
    assertPrescriptionTransition(rx.status, 'READY');

    const now = new Date();
    const holdHours = rx.pharmacy?.readyHoldHours ?? 24;
    const reservationHoldUntil = new Date(now.getTime() + holdHours * 3_600_000);

    await this.prisma.$transaction(async (tx) => {
      const updated = await tx.prescription.updateMany({
        where: { id: rx.id, status: 'PREPARING' },
        data: { status: 'READY', readyAt: now },
      });
      if (updated.count !== 1) {
        throw new ConflictException({
          code: ErrorCodes.INVALID_TRANSITION,
          message: 'Prescription status changed concurrently',
        });
      }

      await tx.reservation.updateMany({
        where: {
          prescriptionItemId: { in: rx.items.map((i) => i.id) },
          status: 'ACTIVE',
        },
        data: { expiresAt: reservationHoldUntil },
      });

      await tx.prescriptionStatusHistory.create({
        data: {
          prescriptionId: rx.id,
          fromStatus: 'PREPARING',
          toStatus: 'READY',
          changedByUserId: actor.sub,
          reason: 'Prescription prepared and ready for pickup',
        },
      });

      if (rx.patient.userId) {
        await tx.notification.create({
          data: {
            userId: rx.patient.userId,
            pharmacyId: rx.pharmacyId,
            targetRole: 'PATIENT',
            type: 'PRESCRIPTION_READY',
            title: `Prescription ${rx.prescriptionNumber} is ready`,
            message: `Your prescription ${rx.prescriptionNumber} is ready. Book a pickup slot within ${holdHours} hours.`,
            relatedEntityType: 'Prescription',
            relatedEntityId: rx.id,
          },
        });
      }
    });

    const detail = await this.findByIdForActor(rx.id, actor);
    await this.auditService.log({
      actorUserId: actor.sub,
      actorRole: actor.role,
      pharmacyId: rx.pharmacyId,
      action: 'PRESCRIPTION_READY',
      entityType: 'Prescription',
      entityId: rx.id,
      before: { status: 'PREPARING' },
      after: { status: 'READY', reservationHoldUntil },
    });

    return detail;
  }

  async approveControlled(
    actor: AuthenticatedUser,
    prescriptionId: string,
  ): Promise<PrescriptionDetailDto> {
    const rx = await this.loadPrescriptionForStaffAction(prescriptionId, actor);

    if (!['VERIFIED', 'PREPARING', 'READY'].includes(rx.status)) {
      throw new ConflictException({
        code: ErrorCodes.INVALID_TRANSITION,
        message: `Controlled-drug approval requires prescription in VERIFIED, PREPARING, or READY status (current: ${rx.status})`,
      });
    }

    const controlledItems = rx.items.filter((i) => i.drug.isControlled);
    if (controlledItems.length === 0) {
      throw new BadRequestException({
        code: ErrorCodes.VALIDATION_ERROR,
        message: 'Prescription does not contain any controlled drugs',
      });
    }

    if (rx.verifiedById === actor.sub) {
      await this.auditService.log({
        actorUserId: actor.sub,
        actorRole: actor.role,
        pharmacyId: rx.pharmacyId,
        action: 'CONTROLLED_DRUG_SAME_APPROVER_BLOCKED',
        entityType: 'Prescription',
        entityId: rx.id,
      });
      throw new ForbiddenException({
        code: ErrorCodes.SAME_APPROVER_NOT_ALLOWED,
        message: 'Controlled drug second approval must be performed by a different pharmacist',
      });
    }

    await this.prisma.prescription.update({
      where: { id: rx.id },
      data: { controlledApprovedById: actor.sub },
    });

    const detail = await this.findByIdForActor(rx.id, actor);
    await this.auditService.log({
      actorUserId: actor.sub,
      actorRole: actor.role,
      pharmacyId: rx.pharmacyId,
      action: 'CONTROLLED_DRUG_SECOND_APPROVED',
      entityType: 'Prescription',
      entityId: rx.id,
      after: {
        verifiedById: rx.verifiedById,
        controlledApprovedById: actor.sub,
        controlledDrugs: controlledItems.map((c) => ({
          drugId: c.drugId,
          drugName: c.drug.genericName,
          quantity: c.quantity,
        })),
      },
    });

    return detail;
  }

  async dispense(actor: AuthenticatedUser, prescriptionId: string): Promise<PrescriptionDetailDto> {
    const rx = await this.loadPrescriptionForStaffAction(prescriptionId, actor);
    assertPrescriptionTransition(rx.status, 'DISPENSED');

    const controlledItems = rx.items.filter((item) => item.drug.isControlled);
    if (controlledItems.length > 0) {
      if (!rx.controlledApprovedById) {
        throw new ConflictException({
          code: ErrorCodes.CONTROLLED_DRUG_APPROVAL_REQUIRED,
          message: 'Controlled drugs require approval from a second pharmacist before dispensing',
        });
      }
      if (rx.controlledApprovedById === rx.verifiedById) {
        throw new ForbiddenException({
          code: ErrorCodes.SAME_APPROVER_NOT_ALLOWED,
          message: 'Controlled drug second approver cannot be the verifying pharmacist',
        });
      }
    }

    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      const updated = await tx.prescription.updateMany({
        where: { id: rx.id, status: 'READY' },
        data: {
          status: 'DISPENSED',
          dispensedById: actor.sub,
          dispensedAt: now,
        },
      });
      if (updated.count !== 1) {
        throw new ConflictException({
          code: ErrorCodes.INVALID_TRANSITION,
          message: 'Prescription status changed concurrently',
        });
      }

      const activeReservations = await tx.reservation.findMany({
        where: {
          prescriptionItemId: { in: rx.items.map((item) => item.id) },
          status: 'ACTIVE',
        },
        orderBy: [{ batchId: 'asc' }, { id: 'asc' }],
      });

      for (const res of activeReservations) {
        await this.inventoryService.dispenseReservation(
          {
            reservationId: res.id,
            actorUserId: actor.sub,
            pharmacyId: rx.pharmacyId,
            prescriptionId: rx.id,
            reason: `Dispensed for prescription ${rx.prescriptionNumber}`,
            now,
          },
          tx,
        );
      }

      const checkedInBooking = await tx.pickupBooking.findFirst({
        where: { prescriptionId: rx.id, status: 'CHECKED_IN' },
      });
      if (checkedInBooking) {
        await tx.pickupBooking.updateMany({
          where: { id: checkedInBooking.id, status: 'CHECKED_IN' },
          data: { status: 'COMPLETED', completedAt: now },
        });
      }

      await tx.prescriptionStatusHistory.create({
        data: {
          prescriptionId: rx.id,
          fromStatus: 'READY',
          toStatus: 'DISPENSED',
          changedByUserId: actor.sub,
          reason: 'Prescription dispensed to patient',
        },
      });
    });

    const detail = await this.findByIdForActor(rx.id, actor);
    await this.auditService.log({
      actorUserId: actor.sub,
      actorRole: actor.role,
      pharmacyId: rx.pharmacyId,
      action:
        controlledItems.length > 0 ? 'CONTROLLED_PRESCRIPTION_DISPENSED' : 'PRESCRIPTION_DISPENSED',
      entityType: 'Prescription',
      entityId: rx.id,
      before: { status: 'READY' },
      after: {
        status: 'DISPENSED',
        dispensedById: actor.sub,
        serviceTime: detail.serviceTime,
      },
    });

    return detail;
  }

  private async loadPrescriptionForStaffAction(id: string, actor: AuthenticatedUser) {
    const rx = await this.prisma.prescription.findUnique({
      where: { id },
      include: {
        pharmacy: true,
        patient: {
          include: {
            allergies: true,
          },
        },
        items: {
          include: {
            drug: true,
          },
        },
      },
    });

    if (!rx) {
      throw new NotFoundException({
        code: 'PRESCRIPTION_NOT_FOUND',
        message: 'Prescription not found',
      });
    }

    await this.accessPolicy.assertPharmacyScope(actor, rx.pharmacyId, {
      entityType: 'Prescription',
      entityId: rx.id,
    });

    return rx;
  }

  private async evaluateSafety(rx: {
    patient: { allergies: PatientAllergy[] };
    items: Array<{ drugId: string; drug: Drug }>;
  }): Promise<{
    allergyConflicts: AllergyConflictWarningDto[];
    interactions: DrugInteractionWarningDto[];
    requiresOverride: boolean;
  }> {
    const allergyConflicts: AllergyConflictWarningDto[] = [];
    for (const item of rx.items) {
      for (const allergy of rx.patient.allergies) {
        const token = allergy.allergen.trim().toUpperCase();
        const matchesSpecificDrug = allergy.drugId === item.drugId;
        const matchesDrugClass = item.drug.drugClass.trim().toUpperCase() === token;
        const matchesName = item.drug.genericName.trim().toUpperCase().includes(token);

        if (matchesSpecificDrug || matchesDrugClass || matchesName) {
          allergyConflicts.push({
            drugId: item.drugId,
            drugName: item.drug.genericName,
            allergen: allergy.allergen,
            severity: allergy.severity,
            reactionNote: allergy.reactionNote,
          });
        }
      }
    }

    const interactions: DrugInteractionWarningDto[] = [];
    if (rx.items.length >= 2) {
      const drugById = new Map(rx.items.map((i) => [i.drugId, i.drug]));
      const sortedIds = [...drugById.keys()].sort((a, b) => a.localeCompare(b));
      const pairs: Array<{ drugAId: string; drugBId: string }> = [];

      for (let i = 0; i < sortedIds.length; i += 1) {
        for (let j = i + 1; j < sortedIds.length; j += 1) {
          pairs.push({ drugAId: sortedIds[i], drugBId: sortedIds[j] });
        }
      }

      const foundInteractions: DrugInteraction[] = await this.prisma.drugInteraction.findMany({
        where: { OR: pairs },
      });

      for (const inter of foundInteractions) {
        const drugA = drugById.get(inter.drugAId);
        const drugB = drugById.get(inter.drugBId);
        if (!drugA || !drugB) continue;
        interactions.push({
          drugAId: drugA.id,
          drugAName: drugA.genericName,
          drugBId: drugB.id,
          drugBName: drugB.genericName,
          severity: inter.severity,
          note: inter.note,
        });
      }
    }

    const hasMajorInteraction = interactions.some((i) => i.severity === 'MAJOR');
    return {
      allergyConflicts,
      interactions,
      requiresOverride: allergyConflicts.length > 0 || hasMajorInteraction,
    };
  }

  private async evaluateStockAvailability(rx: {
    pharmacyId: string;
    pharmacy: { minRemainingShelfLifeDays: number };
    items: Array<{ drugId: string; quantity: number; drug: Drug }>;
  }): Promise<ItemStockCheckDto[]> {
    const minShelfLifeDays = Math.max(1, rx.pharmacy?.minRemainingShelfLifeDays ?? 30);
    const minEligibleDate = addUtcDays(new Date(), minShelfLifeDays);

    const batches = await this.prisma.batch.findMany({
      where: {
        pharmacyId: rx.pharmacyId,
        drugId: { in: rx.items.map((i) => i.drugId) },
        status: 'AVAILABLE',
        expiryDate: { gt: addUtcDays(minEligibleDate, -1) },
      },
    });

    return rx.items.map((item) => {
      const available = batches
        .filter((b) => b.drugId === item.drugId)
        .reduce((sum, b) => sum + Math.max(0, b.quantityOnHand - b.quantityReserved), 0);

      return {
        drugId: item.drugId,
        drugName: item.drug.genericName,
        requestedQuantity: item.quantity,
        eligibleAvailableQuantity: available,
        hasSufficientStock: available >= item.quantity,
      };
    });
  }

  private readonly detailInclude = {
    pharmacy: {
      select: {
        nonCompoundedTargetMinutes: true,
        compoundedTargetMinutes: true,
      },
    },
    patient: {
      select: {
        userId: true,
        fullName: true,
        medicalRecordNumber: true,
      },
    },
    items: {
      include: {
        drug: {
          select: {
            sku: true,
            genericName: true,
            strength: true,
            isControlled: true,
          },
        },
        reservations: {
          include: {
            batch: { select: { batchNumber: true } },
          },
        },
      },
    },
    statusHistory: {
      orderBy: { changedAt: 'asc' as const },
    },
  };

  private toDetailDto(prescription: {
    id: string;
    prescriptionNumber: string;
    pharmacyId: string;
    patientId: string;
    doctorId: string;
    status: PrescriptionStatus;
    isCompounded: boolean;
    clinicalNotes?: string | null;
    rejectionReason?: string | null;
    safetyOverrideReason?: string | null;
    verifiedById?: string | null;
    controlledApprovedById?: string | null;
    dispensedById?: string | null;
    submittedAt: Date;
    verifiedAt?: Date | null;
    preparingAt?: Date | null;
    readyAt?: Date | null;
    dispensedAt?: Date | null;
    expiresAt: Date;
    pharmacy?: {
      nonCompoundedTargetMinutes: number;
      compoundedTargetMinutes: number;
    } | null;
    patient?: {
      userId: string | null;
      fullName?: string;
      medicalRecordNumber?: string;
    } | null;
    items: Array<{
      id: string;
      drugId: string;
      dose: string;
      frequency: string;
      quantity: number;
      instructions: string;
      drug?: {
        sku: string;
        genericName: string;
        strength: string;
        isControlled: boolean;
      } | null;
      reservations?: Array<{
        id: string;
        batchId: string;
        quantity: number;
        status: 'ACTIVE' | 'DISPENSED' | 'RELEASED';
        batch?: { batchNumber: string } | null;
      }>;
    }>;
    statusHistory?: Array<{
      id: string;
      fromStatus: PrescriptionStatus | null;
      toStatus: PrescriptionStatus;
      changedByUserId: string | null;
      reason: string | null;
      changedAt: Date;
    }>;
  }): PrescriptionDetailDto {
    const targetMinutes = prescription.isCompounded
      ? (prescription.pharmacy?.compoundedTargetMinutes ?? 60)
      : (prescription.pharmacy?.nonCompoundedTargetMinutes ?? 30);

    const waitingMinutes = prescription.dispensedAt
      ? Math.round(
          (prescription.dispensedAt.getTime() - prescription.submittedAt.getTime()) / 60_000,
        )
      : null;

    return {
      id: prescription.id,
      prescriptionNumber: prescription.prescriptionNumber,
      pharmacyId: prescription.pharmacyId,
      patientId: prescription.patientId,
      patientName: prescription.patient?.fullName ?? null,
      patientMrn: prescription.patient?.medicalRecordNumber ?? null,
      doctorId: prescription.doctorId,
      status: prescription.status,
      isCompounded: prescription.isCompounded,
      clinicalNotes: prescription.clinicalNotes ?? null,
      rejectionReason: prescription.rejectionReason ?? null,
      safetyOverrideReason: prescription.safetyOverrideReason ?? null,
      verifiedById: prescription.verifiedById ?? null,
      controlledApprovedById: prescription.controlledApprovedById ?? null,
      dispensedById: prescription.dispensedById ?? null,
      submittedAt: prescription.submittedAt,
      verifiedAt: prescription.verifiedAt ?? null,
      preparingAt: prescription.preparingAt ?? null,
      readyAt: prescription.readyAt ?? null,
      dispensedAt: prescription.dispensedAt ?? null,
      expiresAt: prescription.expiresAt,
      serviceTime: {
        targetMinutes,
        waitingMinutes,
        withinTarget: waitingMinutes !== null ? waitingMinutes <= targetMinutes : null,
      },
      items: prescription.items.map((item) => ({
        id: item.id,
        drugId: item.drugId,
        drugSku: item.drug?.sku ?? null,
        drugName: item.drug?.genericName ?? null,
        drugStrength: item.drug?.strength ?? null,
        isControlled: item.drug?.isControlled ?? false,
        dose: item.dose,
        frequency: item.frequency,
        quantity: item.quantity,
        instructions: item.instructions,
        reservations: (item.reservations ?? []).map((r) => ({
          id: r.id,
          batchId: r.batchId,
          batchNumber: r.batch?.batchNumber ?? null,
          quantity: r.quantity,
          status: r.status,
        })),
      })),
      statusHistory: prescription.statusHistory ?? [],
    };
  }
}
