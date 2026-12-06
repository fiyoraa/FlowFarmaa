import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { AuditService } from '../audit/audit.service';
import { AccessPolicyService } from '../auth/access-policy.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import { ErrorCodes } from '../common/error-codes';
import { PrismaService } from '../database/prisma.service';
import type {
  CancelPickupBookingDto,
  CreatePickupBookingDto,
  CreatePickupCounterDto,
  CreatePickupSlotDto,
  ListPickupBookingsQueryDto,
  ListPickupSlotsQueryDto,
  PaginatedPickupBookingsResponseDto,
  PickupBookingDto,
  PickupCounterDto,
  PickupSlotDto,
  UpdatePickupCounterDto,
  UpdatePickupSlotDto,
} from './dto/pickup.dto';
import { assertBookingTransition } from './pickup-booking-state-machine';

@Injectable()
export class PickupService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly accessPolicy: AccessPolicyService,
    private readonly auditService: AuditService,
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

  async listCounters(actor: AuthenticatedUser, pharmacyId?: string): Promise<PickupCounterDto[]> {
    const scopedPharmacyId =
      actor.role === 'PHARMACIST' || actor.role === 'PHARMACY_ADMIN'
        ? this.requireStaffPharmacyId(actor)
        : pharmacyId;

    return this.prisma.pickupCounter.findMany({
      where: {
        ...(scopedPharmacyId ? { pharmacyId: scopedPharmacyId } : {}),
        isActive: true,
      },
      select: {
        id: true,
        pharmacyId: true,
        code: true,
        name: true,
        isActive: true,
      },
      orderBy: { code: 'asc' },
    });
  }

  async createCounter(
    actor: AuthenticatedUser,
    dto: CreatePickupCounterDto,
  ): Promise<PickupCounterDto> {
    const pharmacyId = this.requireStaffPharmacyId(actor);
    await this.accessPolicy.assertPharmacyScope(actor, pharmacyId, {
      entityType: 'PickupCounter',
      entityId: dto.code,
    });

    const normalizedCode = dto.code.trim().toUpperCase();
    const existing = await this.prisma.pickupCounter.findUnique({
      where: { code: normalizedCode },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException({
        code: 'COUNTER_CODE_CONFLICT',
        message: `Pickup counter "${normalizedCode}" already exists`,
      });
    }

    const created = await this.prisma.pickupCounter.create({
      data: {
        pharmacyId,
        code: normalizedCode,
        name: dto.name.trim(),
      },
      select: {
        id: true,
        pharmacyId: true,
        code: true,
        name: true,
        isActive: true,
      },
    });

    await this.auditService.log({
      actorUserId: actor.sub,
      actorRole: actor.role,
      pharmacyId,
      action: 'PICKUP_COUNTER_CREATED',
      entityType: 'PickupCounter',
      entityId: created.id,
      after: created as unknown as Record<string, unknown>,
    });

    return created;
  }

  async updateCounter(
    actor: AuthenticatedUser,
    id: string,
    dto: UpdatePickupCounterDto,
  ): Promise<PickupCounterDto> {
    const existing = await this.prisma.pickupCounter.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException({
        code: 'COUNTER_NOT_FOUND',
        message: 'Pickup counter not found',
      });
    }

    await this.accessPolicy.assertPharmacyScope(actor, existing.pharmacyId, {
      entityType: 'PickupCounter',
      entityId: id,
    });

    const updated = await this.prisma.pickupCounter.update({
      where: { id },
      data: {
        name: dto.name ? dto.name.trim() : existing.name,
        isActive: dto.isActive ?? existing.isActive,
      },
      select: {
        id: true,
        pharmacyId: true,
        code: true,
        name: true,
        isActive: true,
      },
    });

    await this.auditService.log({
      actorUserId: actor.sub,
      actorRole: actor.role,
      pharmacyId: existing.pharmacyId,
      action: 'PICKUP_COUNTER_UPDATED',
      entityType: 'PickupCounter',
      entityId: id,
      before: { name: existing.name, isActive: existing.isActive },
      after: updated as unknown as Record<string, unknown>,
    });

    return updated;
  }

  async listSlots(
    actor: AuthenticatedUser,
    query: ListPickupSlotsQueryDto,
  ): Promise<PickupSlotDto[]> {
    const scopedPharmacyId =
      actor.role === 'PHARMACIST' || actor.role === 'PHARMACY_ADMIN'
        ? this.requireStaffPharmacyId(actor)
        : query.pharmacyId;

    const slots = await this.prisma.pickupSlot.findMany({
      where: {
        isActive: true,
        ...(query.counterId ? { counterId: query.counterId } : {}),
        ...(query.date ? { slotDate: new Date(`${query.date}T00:00:00.000Z`) } : {}),
        counter: {
          isActive: true,
          ...(scopedPharmacyId ? { pharmacyId: scopedPharmacyId } : {}),
        },
      },
      include: {
        counter: {
          select: { code: true, name: true, pharmacyId: true },
        },
      },
      orderBy: [{ startTime: 'asc' }, { counterId: 'asc' }],
    });

    return slots
      .filter((s) => (query.availableOnly ? s.booked < s.capacity : true))
      .map((s) => this.toSlotDto(s));
  }

  async createSlot(actor: AuthenticatedUser, dto: CreatePickupSlotDto): Promise<PickupSlotDto> {
    const counter = await this.prisma.pickupCounter.findUnique({
      where: { id: dto.counterId },
    });
    if (!counter) {
      throw new NotFoundException({
        code: 'COUNTER_NOT_FOUND',
        message: 'Pickup counter not found',
      });
    }

    await this.accessPolicy.assertPharmacyScope(actor, counter.pharmacyId, {
      entityType: 'PickupCounter',
      entityId: counter.id,
    });

    const startTime = new Date(dto.startTime);
    const endTime = new Date(dto.endTime);
    if (endTime.getTime() <= startTime.getTime()) {
      throw new BadRequestException({
        code: ErrorCodes.VALIDATION_ERROR,
        message: 'endTime must be later than startTime',
      });
    }

    const existingOverlap = await this.prisma.pickupSlot.findFirst({
      where: { counterId: counter.id, startTime },
      select: { id: true },
    });
    if (existingOverlap) {
      throw new ConflictException({
        code: 'PICKUP_SLOT_CONFLICT',
        message: 'A slot with this startTime already exists at the counter',
      });
    }

    const created = await this.prisma.pickupSlot.create({
      data: {
        counterId: counter.id,
        slotDate: new Date(`${dto.slotDate}T00:00:00.000Z`),
        startTime,
        endTime,
        capacity: dto.capacity,
        booked: 0,
      },
      include: {
        counter: {
          select: { code: true, name: true, pharmacyId: true },
        },
      },
    });

    const result = this.toSlotDto(created);
    await this.auditService.log({
      actorUserId: actor.sub,
      actorRole: actor.role,
      pharmacyId: counter.pharmacyId,
      action: 'PICKUP_SLOT_CREATED',
      entityType: 'PickupSlot',
      entityId: result.id,
      after: {
        counterId: result.counterId,
        startTime: result.startTime,
        capacity: result.capacity,
      },
    });

    return result;
  }

  async updateSlot(
    actor: AuthenticatedUser,
    id: string,
    dto: UpdatePickupSlotDto,
  ): Promise<PickupSlotDto> {
    const existing = await this.prisma.pickupSlot.findUnique({
      where: { id },
      include: {
        counter: { select: { code: true, name: true, pharmacyId: true } },
      },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'SLOT_NOT_FOUND',
        message: 'Pickup slot not found',
      });
    }

    await this.accessPolicy.assertPharmacyScope(actor, existing.counter.pharmacyId, {
      entityType: 'PickupSlot',
      entityId: id,
    });

    if (dto.capacity !== undefined && dto.capacity < existing.booked) {
      throw new ConflictException({
        code: ErrorCodes.VALIDATION_ERROR,
        message: `Cannot reduce capacity (${dto.capacity}) below current bookings (${existing.booked})`,
      });
    }

    const updated = await this.prisma.pickupSlot.update({
      where: { id },
      data: {
        capacity: dto.capacity ?? existing.capacity,
        isActive: dto.isActive ?? existing.isActive,
      },
      include: {
        counter: { select: { code: true, name: true, pharmacyId: true } },
      },
    });

    return this.toSlotDto(updated);
  }

  async listBookings(
    actor: AuthenticatedUser,
    query: ListPickupBookingsQueryDto,
  ): Promise<PaginatedPickupBookingsResponseDto> {
    const where: Prisma.PickupBookingWhereInput = {};
    if (actor.role === 'PATIENT') {
      if (!actor.patientId) {
        return {
          items: [],
          meta: { page: query.page, limit: query.limit, total: 0, totalPages: 1 },
        };
      }
      where.patientId = actor.patientId;
    } else {
      const pharmacyId = this.requireStaffPharmacyId(actor);
      where.slot = { counter: { pharmacyId } };
    }

    if (query.status) {
      where.status = query.status;
    }

    const skip = (query.page - 1) * query.limit;
    const [items, total] = await Promise.all([
      this.prisma.pickupBooking.findMany({
        where,
        include: this.bookingInclude,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip,
        take: query.limit,
      }),
      this.prisma.pickupBooking.count({ where }),
    ]);

    return {
      items: items.map((b) => this.toBookingDto(b)),
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
      },
    };
  }

  /**
   * Business Rules 11 & 12: Reserves a pickup slot for a READY prescription without overbooking
   * using an atomic conditional UPDATE (`booked < capacity`) inside a PostgreSQL transaction.
   */
  async createBooking(
    actor: AuthenticatedUser,
    dto: CreatePickupBookingDto,
    now: Date = new Date(),
  ): Promise<PickupBookingDto> {
    if (!actor.patientId) {
      throw new ForbiddenException({
        code: ErrorCodes.RESOURCE_ACCESS_DENIED,
        message: 'Patient profile required to book a pickup slot',
      });
    }

    const prescription = await this.prisma.prescription.findUnique({
      where: { id: dto.prescriptionId },
      select: {
        id: true,
        prescriptionNumber: true,
        pharmacyId: true,
        patientId: true,
        status: true,
      },
    });
    if (!prescription) {
      throw new NotFoundException({
        code: 'PRESCRIPTION_NOT_FOUND',
        message: 'Prescription not found',
      });
    }

    if (prescription.patientId !== actor.patientId) {
      throw new ForbiddenException({
        code: ErrorCodes.RESOURCE_ACCESS_DENIED,
        message: 'Patients can only book pickup slots for their own prescriptions',
      });
    }

    if (prescription.status !== 'READY') {
      throw new ConflictException({
        code: ErrorCodes.PRESCRIPTION_NOT_READY,
        message: `Prescription ${prescription.prescriptionNumber} must be READY before booking a pickup slot (current: ${prescription.status})`,
      });
    }

    const slot = await this.prisma.pickupSlot.findUnique({
      where: { id: dto.slotId },
      include: {
        counter: { select: { id: true, code: true, name: true, pharmacyId: true, isActive: true } },
      },
    });
    if (!slot || !slot.isActive || !slot.counter.isActive) {
      throw new NotFoundException({
        code: 'SLOT_NOT_FOUND',
        message: 'Active pickup slot not found',
      });
    }

    if (slot.counter.pharmacyId !== prescription.pharmacyId) {
      throw new BadRequestException({
        code: ErrorCodes.CROSS_PHARMACY_FORBIDDEN,
        message: 'Pickup slot belongs to a different pharmacy depot than the prescription',
      });
    }

    if (slot.endTime.getTime() <= now.getTime()) {
      throw new BadRequestException({
        code: ErrorCodes.VALIDATION_ERROR,
        message: 'Cannot book a pickup slot that has already ended',
      });
    }

    const bookingCode = `PKP-${randomUUID().slice(0, 6).toUpperCase()}`;

    const createdId = await this.prisma.$transaction(async (tx) => {
      const existingActive = await tx.pickupBooking.findFirst({
        where: {
          prescriptionId: prescription.id,
          status: { in: ['CONFIRMED', 'CHECKED_IN'] },
        },
        select: { id: true },
      });
      if (existingActive) {
        throw new ConflictException({
          code: 'ACTIVE_BOOKING_EXISTS',
          message: 'This prescription already has an active pickup booking',
        });
      }

      // Atomic conditional increment prevents concurrent bookings from pushing booked > capacity
      const updatedRows = await tx.$executeRaw(Prisma.sql`
        UPDATE pickup_slots
        SET booked = booked + 1, updated_at = NOW()
        WHERE id = ${slot.id}::uuid
          AND is_active = true
          AND booked < capacity
      `);

      if (updatedRows !== 1) {
        throw new ConflictException({
          code: ErrorCodes.SLOT_FULL,
          message: 'Selected pickup slot has reached full capacity',
        });
      }

      const booking = await tx.pickupBooking.create({
        data: {
          prescriptionId: prescription.id,
          slotId: slot.id,
          patientId: actor.patientId!,
          bookingCode,
          status: 'CONFIRMED',
        },
      });

      return booking.id;
    });

    const created = await this.findBookingById(createdId);
    await this.auditService.log({
      actorUserId: actor.sub,
      actorRole: actor.role,
      pharmacyId: prescription.pharmacyId,
      action: 'PICKUP_BOOKING_CREATED',
      entityType: 'PickupBooking',
      entityId: created.id,
      after: {
        bookingCode: created.bookingCode,
        prescriptionId: created.prescriptionId,
        slotId: created.slotId,
      },
    });

    return created;
  }

  async cancelBooking(
    actor: AuthenticatedUser,
    bookingId: string,
    dto: CancelPickupBookingDto,
    now: Date = new Date(),
  ): Promise<PickupBookingDto> {
    const booking = await this.prisma.pickupBooking.findUnique({
      where: { id: bookingId },
      include: {
        slot: {
          include: {
            counter: {
              include: {
                pharmacy: { select: { cancelCutoffMinutes: true } },
              },
            },
          },
        },
      },
    });

    if (!booking) {
      throw new NotFoundException({
        code: 'BOOKING_NOT_FOUND',
        message: 'Pickup booking not found',
      });
    }

    if (booking.patientId !== actor.patientId) {
      throw new ForbiddenException({
        code: ErrorCodes.RESOURCE_ACCESS_DENIED,
        message: 'Patients can only cancel their own pickup bookings',
      });
    }

    assertBookingTransition(booking.status, 'CANCELLED');

    const cutoffMinutes = booking.slot.counter.pharmacy.cancelCutoffMinutes ?? 30;
    const cutoffDeadline = booking.slot.startTime.getTime() - cutoffMinutes * 60_000;
    if (now.getTime() > cutoffDeadline) {
      throw new ConflictException({
        code: ErrorCodes.CANCEL_CUTOFF_PASSED,
        message: `Pickup bookings can only be cancelled at least ${cutoffMinutes} minutes before the slot starts`,
      });
    }

    const cancelReason = dto.reason?.trim() || 'Cancelled by patient';

    await this.prisma.$transaction(async (tx) => {
      const updated = await tx.pickupBooking.updateMany({
        where: { id: booking.id, status: 'CONFIRMED' },
        data: {
          status: 'CANCELLED',
          cancelledAt: now,
          cancelReason,
        },
      });
      if (updated.count !== 1) {
        throw new ConflictException({
          code: ErrorCodes.INVALID_TRANSITION,
          message: 'Booking status changed concurrently',
        });
      }

      await tx.$executeRaw(Prisma.sql`
        UPDATE pickup_slots
        SET booked = booked - 1, updated_at = NOW()
        WHERE id = ${booking.slotId}::uuid AND booked > 0
      `);
    });

    const result = await this.findBookingById(booking.id);
    await this.auditService.log({
      actorUserId: actor.sub,
      actorRole: actor.role,
      pharmacyId: booking.slot.counter.pharmacyId,
      action: 'PICKUP_BOOKING_CANCELLED',
      entityType: 'PickupBooking',
      entityId: result.id,
      before: { status: 'CONFIRMED' },
      after: { status: 'CANCELLED', cancelReason },
    });

    return result;
  }

  async checkInBooking(
    actor: AuthenticatedUser,
    bookingId: string,
    now: Date = new Date(),
  ): Promise<PickupBookingDto> {
    const booking = await this.prisma.pickupBooking.findUnique({
      where: { id: bookingId },
      include: {
        prescription: { select: { status: true } },
        slot: {
          include: {
            counter: { select: { pharmacyId: true } },
          },
        },
      },
    });

    if (!booking) {
      throw new NotFoundException({
        code: 'BOOKING_NOT_FOUND',
        message: 'Pickup booking not found',
      });
    }

    await this.accessPolicy.assertPharmacyScope(actor, booking.slot.counter.pharmacyId, {
      entityType: 'PickupBooking',
      entityId: booking.id,
    });

    assertBookingTransition(booking.status, 'CHECKED_IN');

    if (booking.isAtRisk || booking.prescription.status !== 'READY') {
      throw new ConflictException({
        code: ErrorCodes.SLOT_AT_RISK,
        message:
          booking.atRiskReason ??
          `Pickup booking cannot be checked in because prescription status is ${booking.prescription.status}`,
      });
    }

    await this.prisma.pickupBooking.updateMany({
      where: { id: booking.id, status: 'CONFIRMED' },
      data: {
        status: 'CHECKED_IN',
        checkedInAt: now,
      },
    });

    const result = await this.findBookingById(booking.id);
    await this.auditService.log({
      actorUserId: actor.sub,
      actorRole: actor.role,
      pharmacyId: booking.slot.counter.pharmacyId,
      action: 'PICKUP_BOOKING_CHECKED_IN',
      entityType: 'PickupBooking',
      entityId: result.id,
      before: { status: 'CONFIRMED' },
      after: { status: 'CHECKED_IN' },
    });

    return result;
  }

  async completeBooking(
    actor: AuthenticatedUser,
    bookingId: string,
    now: Date = new Date(),
  ): Promise<PickupBookingDto> {
    const booking = await this.prisma.pickupBooking.findUnique({
      where: { id: bookingId },
      include: {
        slot: {
          include: {
            counter: { select: { pharmacyId: true } },
          },
        },
      },
    });

    if (!booking) {
      throw new NotFoundException({
        code: 'BOOKING_NOT_FOUND',
        message: 'Pickup booking not found',
      });
    }

    await this.accessPolicy.assertPharmacyScope(actor, booking.slot.counter.pharmacyId, {
      entityType: 'PickupBooking',
      entityId: booking.id,
    });

    assertBookingTransition(booking.status, 'COMPLETED');

    await this.prisma.pickupBooking.updateMany({
      where: { id: booking.id, status: 'CHECKED_IN' },
      data: {
        status: 'COMPLETED',
        completedAt: now,
      },
    });

    const result = await this.findBookingById(booking.id);
    await this.auditService.log({
      actorUserId: actor.sub,
      actorRole: actor.role,
      pharmacyId: booking.slot.counter.pharmacyId,
      action: 'PICKUP_BOOKING_COMPLETED',
      entityType: 'PickupBooking',
      entityId: result.id,
      before: { status: 'CHECKED_IN' },
      after: { status: 'COMPLETED' },
    });

    return result;
  }

  private async findBookingById(id: string): Promise<PickupBookingDto> {
    const booking = await this.prisma.pickupBooking.findUnique({
      where: { id },
      include: this.bookingInclude,
    });
    if (!booking) {
      throw new NotFoundException({
        code: 'BOOKING_NOT_FOUND',
        message: 'Pickup booking not found',
      });
    }
    return this.toBookingDto(booking);
  }

  private readonly bookingInclude = {
    prescription: { select: { prescriptionNumber: true } },
    slot: {
      include: {
        counter: { select: { code: true, name: true } },
      },
    },
  };

  private toSlotDto(slot: {
    id: string;
    counterId: string;
    slotDate: Date;
    startTime: Date;
    endTime: Date;
    capacity: number;
    booked: number;
    isActive: boolean;
    counter: { code: string; name: string; pharmacyId: string };
  }): PickupSlotDto {
    return {
      id: slot.id,
      counterId: slot.counterId,
      counterCode: slot.counter.code,
      counterName: slot.counter.name,
      pharmacyId: slot.counter.pharmacyId,
      slotDate: slot.slotDate,
      startTime: slot.startTime,
      endTime: slot.endTime,
      capacity: slot.capacity,
      booked: slot.booked,
      remainingCapacity: Math.max(0, slot.capacity - slot.booked),
      isActive: slot.isActive,
    };
  }

  private toBookingDto(booking: {
    id: string;
    bookingCode: string;
    prescriptionId: string;
    slotId: string;
    patientId: string;
    status: 'CONFIRMED' | 'CHECKED_IN' | 'COMPLETED' | 'CANCELLED' | 'NO_SHOW';
    isAtRisk: boolean;
    atRiskReason: string | null;
    checkedInAt: Date | null;
    completedAt: Date | null;
    cancelledAt: Date | null;
    cancelReason: string | null;
    createdAt: Date;
    prescription: { prescriptionNumber: string };
    slot: {
      startTime: Date;
      endTime: Date;
      counter: { code: string; name: string };
    };
  }): PickupBookingDto {
    return {
      id: booking.id,
      bookingCode: booking.bookingCode,
      prescriptionId: booking.prescriptionId,
      prescriptionNumber: booking.prescription.prescriptionNumber,
      slotId: booking.slotId,
      counterCode: booking.slot.counter.code,
      counterName: booking.slot.counter.name,
      slotStartTime: booking.slot.startTime,
      slotEndTime: booking.slot.endTime,
      patientId: booking.patientId,
      status: booking.status,
      isAtRisk: booking.isAtRisk,
      atRiskReason: booking.atRiskReason,
      checkedInAt: booking.checkedInAt,
      completedAt: booking.completedAt,
      cancelledAt: booking.cancelledAt,
      cancelReason: booking.cancelReason,
      createdAt: booking.createdAt,
    };
  }
}
