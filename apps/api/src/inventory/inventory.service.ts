import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  BatchStatus,
  Prisma,
  type Drug,
  type Refrigerator,
  type StorageLocation,
} from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { AccessPolicyService } from '../auth/access-policy.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import { PrismaService } from '../database/prisma.service';
import type { AdjustStockDto } from './dto/adjust-stock.dto';
import type { CreateBatchDto } from './dto/create-batch.dto';
import type { DiscardBatchDto } from './dto/discard-batch.dto';
import type {
  ListBatchesQueryDto,
  ListLedgerQueryDto,
  OverviewQueryDto,
} from './dto/inventory-queries.dto';
import type {
  BatchDto,
  DrugStockOverviewItemDto,
  PaginatedBatchesResponseDto,
  PaginatedLedgerResponseDto,
  PaginatedOverviewResponseDto,
  StockLedgerEntryDto,
  StorageLocationSummaryDto,
} from './dto/inventory-responses.dto';
import type { ReceiveStockDto } from './dto/receive-stock.dto';
import type { UpdateBatchDto } from './dto/update-batch.dto';

export interface LockedBatchRow {
  id: string;
  pharmacyId: string;
  drugId: string;
  batchNumber: string;
  expiryDate: Date;
  quantityOnHand: number;
  quantityReserved: number;
  status: BatchStatus;
}

export interface ReserveStockParams {
  pharmacyId: string;
  drugId: string;
  quantity: number;
  prescriptionItemId: string;
  prescriptionId?: string | null;
  performedByUserId?: string | null;
  expiresAt?: Date | null;
  minShelfLifeDays?: number;
  excursionEventId?: string | null;
  reason?: string;
  now?: Date;
}

export interface ReserveStockResult {
  reservations: Array<{ id: string; batchId: string; quantity: number }>;
  totalReserved: number;
}

export interface ReservationMutationParams {
  reservationId: string;
  actorUserId?: string | null;
  pharmacyId?: string;
  prescriptionId?: string | null;
  excursionEventId?: string | null;
  reason: string;
  now?: Date;
}

export function startOfUtcDay(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

export function addUtcDays(date: Date, days: number): Date {
  const result = startOfUtcDay(date);
  result.setUTCDate(result.getUTCDate() + days);
  return result;
}

@Injectable()
export class InventoryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly accessPolicy: AccessPolicyService,
    private readonly auditService: AuditService,
  ) {}

  private withTx<T>(
    tx: Prisma.TransactionClient | undefined,
    fn: (client: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    if (tx) {
      return fn(tx);
    }
    return this.prisma.$transaction((innerTx) => fn(innerTx));
  }

  private async lockBatchForUpdate(
    tx: Prisma.TransactionClient,
    batchId: string,
  ): Promise<LockedBatchRow> {
    const rows = await tx.$queryRaw<LockedBatchRow[]>(Prisma.sql`
      SELECT
        id,
        pharmacy_id AS "pharmacyId",
        drug_id AS "drugId",
        batch_number AS "batchNumber",
        expiry_date AS "expiryDate",
        quantity_on_hand AS "quantityOnHand",
        quantity_reserved AS "quantityReserved",
        status
      FROM batches
      WHERE id = ${batchId}::uuid
      FOR UPDATE
    `);

    const batch = rows[0];
    if (!batch) {
      throw new NotFoundException({
        code: 'BATCH_NOT_FOUND',
        message: 'Batch not found',
      });
    }
    return batch;
  }

  private async lockEligibleFefoBatches(
    tx: Prisma.TransactionClient,
    pharmacyId: string,
    drugId: string,
    minEligibleExpiryDate: Date,
  ): Promise<LockedBatchRow[]> {
    return tx.$queryRaw<LockedBatchRow[]>(Prisma.sql`
      SELECT
        id,
        pharmacy_id AS "pharmacyId",
        drug_id AS "drugId",
        batch_number AS "batchNumber",
        expiry_date AS "expiryDate",
        quantity_on_hand AS "quantityOnHand",
        quantity_reserved AS "quantityReserved",
        status
      FROM batches
      WHERE pharmacy_id = ${pharmacyId}::uuid
        AND drug_id = ${drugId}::uuid
        AND status = 'AVAILABLE'::"BatchStatus"
        AND expiry_date >= ${minEligibleExpiryDate}::date
        AND (quantity_on_hand - quantity_reserved) > 0
      ORDER BY expiry_date ASC, id ASC
      FOR UPDATE
    `);
  }

  private requireStaffPharmacyId(actor: AuthenticatedUser): string {
    if (!actor.pharmacyId) {
      throw new BadRequestException({
        code: 'PHARMACY_CONTEXT_REQUIRED',
        message: 'Staff user is not assigned to a pharmacy depot',
      });
    }
    return actor.pharmacyId;
  }

  private validateColdChainPlacement(params: {
    drug: Pick<Drug, 'requiresColdChain' | 'genericName'>;
    storageLocation: Pick<StorageLocation, 'id' | 'pharmacyId' | 'locationType'>;
    refrigerator: Pick<Refrigerator, 'id' | 'pharmacyId' | 'storageLocationId' | 'isActive'> | null;
    pharmacyId: string;
  }): void {
    const { drug, storageLocation, refrigerator, pharmacyId } = params;

    if (drug.requiresColdChain) {
      if (
        !refrigerator ||
        refrigerator.pharmacyId !== pharmacyId ||
        !refrigerator.isActive ||
        storageLocation.locationType !== 'REFRIGERATOR' ||
        storageLocation.id !== refrigerator.storageLocationId
      ) {
        throw new BadRequestException({
          code: 'COLD_CHAIN_STORAGE_REQUIRED',
          message: `Cold-chain drug "${drug.genericName}" must be stored in an active refrigerator in the same pharmacy`,
        });
      }
      return;
    }

    if (refrigerator || storageLocation.locationType === 'REFRIGERATOR') {
      throw new BadRequestException({
        code: 'INVALID_STORAGE_LOCATION',
        message: `Ambient/controlled drug "${drug.genericName}" cannot be placed in a cold-chain refrigerator`,
      });
    }
  }

  async listStorageLocations(actor: AuthenticatedUser): Promise<StorageLocationSummaryDto[]> {
    const pharmacyId = this.requireStaffPharmacyId(actor);
    await this.accessPolicy.assertPharmacyScope(actor, pharmacyId, {
      entityType: 'StorageLocation',
      entityId: pharmacyId,
    });

    const locations = await this.prisma.storageLocation.findMany({
      where: { pharmacyId },
      include: {
        refrigerator: {
          select: { id: true, code: true },
        },
      },
      orderBy: { code: 'asc' },
    });

    return locations.map((loc) => ({
      id: loc.id,
      code: loc.code,
      name: loc.name,
      locationType: loc.locationType,
      refrigeratorId: loc.refrigerator?.id ?? null,
      refrigeratorCode: loc.refrigerator?.code ?? null,
    }));
  }

  async createBatch(actor: AuthenticatedUser, dto: CreateBatchDto): Promise<BatchDto> {
    const pharmacyId = this.requireStaffPharmacyId(actor);
    await this.accessPolicy.assertPharmacyScope(actor, pharmacyId, {
      entityType: 'Batch',
      entityId: dto.batchNumber,
    });

    const expiryDate = new Date(`${dto.expiryDate}T00:00:00.000Z`);
    const todayUtc = startOfUtcDay(new Date());
    if (expiryDate.getTime() <= todayUtc.getTime()) {
      throw new BadRequestException({
        code: 'INVALID_EXPIRY_DATE',
        message: 'Batch expiryDate must be in the future',
      });
    }

    const manufacturedDate = dto.manufacturedDate
      ? new Date(`${dto.manufacturedDate}T00:00:00.000Z`)
      : null;
    if (manufacturedDate && manufacturedDate.getTime() >= expiryDate.getTime()) {
      throw new BadRequestException({
        code: 'INVALID_EXPIRY_DATE',
        message: 'manufacturedDate must be earlier than expiryDate',
      });
    }

    const drug = await this.prisma.drug.findUnique({ where: { id: dto.drugId } });
    if (!drug) {
      throw new NotFoundException({
        code: 'DRUG_NOT_FOUND',
        message: 'Drug not found',
      });
    }

    const storageLocation = await this.prisma.storageLocation.findUnique({
      where: { id: dto.storageLocationId },
    });
    if (!storageLocation) {
      throw new NotFoundException({
        code: 'STORAGE_LOCATION_NOT_FOUND',
        message: 'Storage location not found',
      });
    }
    await this.accessPolicy.assertPharmacyScope(actor, storageLocation.pharmacyId, {
      entityType: 'StorageLocation',
      entityId: storageLocation.id,
    });

    const refrigerator = dto.refrigeratorId
      ? await this.prisma.refrigerator.findUnique({ where: { id: dto.refrigeratorId } })
      : null;
    if (dto.refrigeratorId && !refrigerator) {
      throw new NotFoundException({
        code: 'REFRIGERATOR_NOT_FOUND',
        message: 'Refrigerator not found',
      });
    }

    this.validateColdChainPlacement({
      drug,
      storageLocation,
      refrigerator,
      pharmacyId,
    });

    const normalizedBatchNumber = dto.batchNumber.trim();
    const existingBatch = await this.prisma.batch.findFirst({
      where: {
        pharmacyId,
        drugId: dto.drugId,
        batchNumber: normalizedBatchNumber,
      },
      select: { id: true },
    });
    if (existingBatch) {
      throw new ConflictException({
        code: 'BATCH_ALREADY_EXISTS',
        message: `Batch "${normalizedBatchNumber}" already exists for this drug in your pharmacy`,
      });
    }

    const createdId = await this.prisma.$transaction(async (tx) => {
      const created = await tx.batch.create({
        data: {
          pharmacyId,
          drugId: dto.drugId,
          storageLocationId: dto.storageLocationId,
          refrigeratorId: dto.refrigeratorId ?? null,
          batchNumber: normalizedBatchNumber,
          manufacturedDate,
          expiryDate,
          quantityOnHand: 0,
          quantityReserved: 0,
          status: 'AVAILABLE',
        },
      });

      if (dto.initialQuantity > 0) {
        await this.receiveStockInTx(tx, {
          batchId: created.id,
          pharmacyId,
          quantity: dto.initialQuantity,
          performedByUserId: actor.sub,
          reason: dto.receiveReason?.trim() || 'Initial batch receipt',
        });
      }

      return created.id;
    });

    const result = await this.getBatchById(actor, createdId);
    await this.auditService.log({
      actorUserId: actor.sub,
      actorRole: actor.role,
      pharmacyId,
      action: 'BATCH_CREATED',
      entityType: 'Batch',
      entityId: result.id,
      after: {
        batchNumber: result.batchNumber,
        drugId: result.drugId,
        quantityOnHand: result.quantityOnHand,
        expiryDate: result.expiryDate,
      },
    });

    return result;
  }

  async updateBatchMetadata(
    actor: AuthenticatedUser,
    batchId: string,
    dto: UpdateBatchDto,
  ): Promise<BatchDto> {
    const existing = await this.prisma.batch.findUnique({
      where: { id: batchId },
      include: { drug: true },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'BATCH_NOT_FOUND',
        message: 'Batch not found',
      });
    }

    await this.accessPolicy.assertPharmacyScope(actor, existing.pharmacyId, {
      entityType: 'Batch',
      entityId: existing.id,
    });

    const nextStorageId = dto.storageLocationId ?? existing.storageLocationId;
    const nextRefrigeratorId =
      dto.refrigeratorId !== undefined ? dto.refrigeratorId : existing.refrigeratorId;

    const storageLocation = await this.prisma.storageLocation.findUnique({
      where: { id: nextStorageId },
    });
    if (!storageLocation) {
      throw new NotFoundException({
        code: 'STORAGE_LOCATION_NOT_FOUND',
        message: 'Storage location not found',
      });
    }
    await this.accessPolicy.assertPharmacyScope(actor, storageLocation.pharmacyId, {
      entityType: 'StorageLocation',
      entityId: storageLocation.id,
    });

    const refrigerator = nextRefrigeratorId
      ? await this.prisma.refrigerator.findUnique({ where: { id: nextRefrigeratorId } })
      : null;
    if (nextRefrigeratorId && !refrigerator) {
      throw new NotFoundException({
        code: 'REFRIGERATOR_NOT_FOUND',
        message: 'Refrigerator not found',
      });
    }

    this.validateColdChainPlacement({
      drug: existing.drug,
      storageLocation,
      refrigerator,
      pharmacyId: existing.pharmacyId,
    });

    const nextManufacturedDate =
      dto.manufacturedDate !== undefined
        ? new Date(`${dto.manufacturedDate}T00:00:00.000Z`)
        : existing.manufacturedDate;

    await this.prisma.batch.update({
      where: { id: batchId },
      data: {
        storageLocationId: nextStorageId,
        refrigeratorId: nextRefrigeratorId,
        manufacturedDate: nextManufacturedDate,
      },
    });

    const updated = await this.getBatchById(actor, batchId);
    await this.auditService.log({
      actorUserId: actor.sub,
      actorRole: actor.role,
      pharmacyId: existing.pharmacyId,
      action: 'BATCH_UPDATED',
      entityType: 'Batch',
      entityId: batchId,
      before: {
        storageLocationId: existing.storageLocationId,
        refrigeratorId: existing.refrigeratorId,
      },
      after: {
        storageLocationId: updated.storageLocationId,
        refrigeratorId: updated.refrigeratorId,
      },
    });

    return updated;
  }

  async receiveStockByActor(
    actor: AuthenticatedUser,
    batchId: string,
    dto: ReceiveStockDto,
  ): Promise<BatchDto> {
    const existing = await this.prisma.batch.findUnique({
      where: { id: batchId },
      select: { id: true, pharmacyId: true, quantityOnHand: true },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'BATCH_NOT_FOUND',
        message: 'Batch not found',
      });
    }

    await this.accessPolicy.assertPharmacyScope(actor, existing.pharmacyId, {
      entityType: 'Batch',
      entityId: batchId,
    });

    await this.receiveStock({
      batchId,
      pharmacyId: existing.pharmacyId,
      quantity: dto.quantity,
      performedByUserId: actor.sub,
      reason: dto.reason.trim(),
    });

    const updated = await this.getBatchById(actor, batchId);
    await this.auditService.log({
      actorUserId: actor.sub,
      actorRole: actor.role,
      pharmacyId: existing.pharmacyId,
      action: 'STOCK_RECEIVED',
      entityType: 'Batch',
      entityId: batchId,
      before: { quantityOnHand: existing.quantityOnHand },
      after: { quantityOnHand: updated.quantityOnHand },
      metadata: { quantity: dto.quantity, reason: dto.reason.trim() },
    });

    return updated;
  }

  async receiveStock(
    params: {
      batchId: string;
      pharmacyId: string;
      quantity: number;
      performedByUserId?: string | null;
      reason: string;
      now?: Date;
    },
    tx?: Prisma.TransactionClient,
  ): Promise<void> {
    await this.withTx(tx, async (client) => {
      await this.receiveStockInTx(client, params);
    });
  }

  private async receiveStockInTx(
    tx: Prisma.TransactionClient,
    params: {
      batchId: string;
      pharmacyId: string;
      quantity: number;
      performedByUserId?: string | null;
      reason: string;
      now?: Date;
    },
  ): Promise<void> {
    if (params.quantity <= 0) {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: 'Receive quantity must be positive',
      });
    }

    const batch = await this.lockBatchForUpdate(tx, params.batchId);
    if (batch.pharmacyId !== params.pharmacyId) {
      throw new ConflictException({
        code: 'CROSS_PHARMACY_FORBIDDEN',
        message: 'Batch belongs to another pharmacy',
      });
    }
    if (batch.status === 'EXPIRED' || batch.status === 'QUARANTINED') {
      throw new BadRequestException({
        code: 'INVALID_BATCH_STATUS',
        message: `Cannot receive stock into a ${batch.status} batch`,
      });
    }

    const todayUtc = startOfUtcDay(params.now ?? new Date());
    if (batch.expiryDate.getTime() <= todayUtc.getTime()) {
      throw new BadRequestException({
        code: 'BATCH_EXPIRED',
        message: 'Cannot receive stock into an expired batch',
      });
    }

    const newOnHand = batch.quantityOnHand + params.quantity;
    const nextStatus: BatchStatus = batch.status === 'DEPLETED' ? 'AVAILABLE' : batch.status;

    await tx.batch.update({
      where: { id: batch.id },
      data: {
        quantityOnHand: newOnHand,
        status: nextStatus,
      },
    });

    await tx.stockLedger.create({
      data: {
        batchId: batch.id,
        pharmacyId: batch.pharmacyId,
        movementType: 'RECEIVE',
        quantity: params.quantity,
        onHandDelta: params.quantity,
        reservedDelta: 0,
        balanceOnHandAfter: newOnHand,
        balanceReservedAfter: batch.quantityReserved,
        performedByUserId: params.performedByUserId ?? null,
        reason: params.reason,
      },
    });
  }

  /**
   * Reserves stock across eligible batches in FEFO order (`expiryDate ASC, id ASC`)
   * using pessimistic row locking (`FOR UPDATE`) to prevent overselling under concurrency.
   */
  async reserve(
    params: ReserveStockParams,
    tx?: Prisma.TransactionClient,
  ): Promise<ReserveStockResult> {
    if (params.quantity <= 0 || !Number.isInteger(params.quantity)) {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: 'Reservation quantity must be a positive integer',
      });
    }

    return this.withTx(tx, async (client) => {
      let minShelfLifeDays = params.minShelfLifeDays;
      if (minShelfLifeDays === undefined) {
        const pharmacy = await client.pharmacy.findUnique({
          where: { id: params.pharmacyId },
          select: { minRemainingShelfLifeDays: true },
        });
        minShelfLifeDays = pharmacy?.minRemainingShelfLifeDays ?? 30;
      }

      const now = params.now ?? new Date();
      // Even if minShelfLifeDays is 0, expired batches (expiryDate <= today) must never be reserved.
      const minEligibleDate = addUtcDays(now, Math.max(1, minShelfLifeDays));

      const eligibleBatches = await this.lockEligibleFefoBatches(
        client,
        params.pharmacyId,
        params.drugId,
        minEligibleDate,
      );

      const totalAvailable = eligibleBatches.reduce(
        (sum, b) => sum + (b.quantityOnHand - b.quantityReserved),
        0,
      );

      if (totalAvailable < params.quantity) {
        throw new ConflictException({
          code: 'INSUFFICIENT_STOCK',
          message: `Insufficient FEFO stock for drug ${params.drugId}: requested ${params.quantity}, available ${totalAvailable}`,
        });
      }

      let remaining = params.quantity;
      const reservations: Array<{ id: string; batchId: string; quantity: number }> = [];

      for (const batch of eligibleBatches) {
        if (remaining === 0) break;

        const available = batch.quantityOnHand - batch.quantityReserved;
        if (available <= 0) continue;

        const take = Math.min(remaining, available);
        const newReserved = batch.quantityReserved + take;

        const updated = await client.batch.updateMany({
          where: {
            id: batch.id,
            status: 'AVAILABLE',
            quantityReserved: batch.quantityReserved,
          },
          data: {
            quantityReserved: newReserved,
          },
        });

        if (updated.count !== 1) {
          throw new ConflictException({
            code: 'CONCURRENT_STOCK_CONFLICT',
            message: 'Concurrent modification detected while reserving stock',
          });
        }

        const reservation = await client.reservation.create({
          data: {
            prescriptionItemId: params.prescriptionItemId,
            batchId: batch.id,
            quantity: take,
            status: 'ACTIVE',
            expiresAt: params.expiresAt ?? null,
          },
        });

        await client.stockLedger.create({
          data: {
            batchId: batch.id,
            pharmacyId: params.pharmacyId,
            movementType: 'RESERVE',
            quantity: take,
            onHandDelta: 0,
            reservedDelta: take,
            balanceOnHandAfter: batch.quantityOnHand,
            balanceReservedAfter: newReserved,
            performedByUserId: params.performedByUserId ?? null,
            prescriptionId: params.prescriptionId ?? null,
            reservationId: reservation.id,
            excursionEventId: params.excursionEventId ?? null,
            reason: params.reason ?? 'FEFO stock reservation',
          },
        });

        reservations.push({
          id: reservation.id,
          batchId: batch.id,
          quantity: take,
        });
        remaining -= take;
      }

      return {
        reservations,
        totalReserved: params.quantity,
      };
    });
  }

  async releaseReservation(
    params: ReservationMutationParams,
    tx?: Prisma.TransactionClient,
  ): Promise<void> {
    await this.withTx(tx, async (client) => {
      const reservation = await client.reservation.findUnique({
        where: { id: params.reservationId },
        include: {
          prescriptionItem: {
            select: { prescriptionId: true },
          },
        },
      });

      if (!reservation) {
        throw new NotFoundException({
          code: 'RESERVATION_NOT_FOUND',
          message: 'Reservation not found',
        });
      }

      const batch = await this.lockBatchForUpdate(client, reservation.batchId);
      if (params.pharmacyId && batch.pharmacyId !== params.pharmacyId) {
        throw new ConflictException({
          code: 'CROSS_PHARMACY_FORBIDDEN',
          message: 'Reservation belongs to another pharmacy',
        });
      }

      const updatedRes = await client.reservation.updateMany({
        where: { id: reservation.id, status: 'ACTIVE' },
        data: {
          status: 'RELEASED',
          releasedReason: params.reason,
        },
      });

      if (updatedRes.count !== 1) {
        throw new ConflictException({
          code: 'RESERVATION_NOT_ACTIVE',
          message: 'Only ACTIVE reservations can be released',
        });
      }

      const newReserved = batch.quantityReserved - reservation.quantity;
      if (newReserved < 0) {
        throw new ConflictException({
          code: 'STOCK_INVARIANT_VIOLATION',
          message: 'Reserved stock cannot become negative',
        });
      }

      await client.batch.update({
        where: { id: batch.id },
        data: { quantityReserved: newReserved },
      });

      await client.stockLedger.create({
        data: {
          batchId: batch.id,
          pharmacyId: batch.pharmacyId,
          movementType: 'RELEASE',
          quantity: reservation.quantity,
          onHandDelta: 0,
          reservedDelta: -reservation.quantity,
          balanceOnHandAfter: batch.quantityOnHand,
          balanceReservedAfter: newReserved,
          performedByUserId: params.actorUserId ?? null,
          prescriptionId:
            params.prescriptionId ?? reservation.prescriptionItem?.prescriptionId ?? null,
          reservationId: reservation.id,
          excursionEventId: params.excursionEventId ?? null,
          reason: params.reason,
        },
      });
    });
  }

  async dispenseReservation(
    params: ReservationMutationParams,
    tx?: Prisma.TransactionClient,
  ): Promise<void> {
    await this.withTx(tx, async (client) => {
      const reservation = await client.reservation.findUnique({
        where: { id: params.reservationId },
        include: {
          prescriptionItem: {
            select: { prescriptionId: true },
          },
        },
      });

      if (!reservation) {
        throw new NotFoundException({
          code: 'RESERVATION_NOT_FOUND',
          message: 'Reservation not found',
        });
      }

      const batch = await this.lockBatchForUpdate(client, reservation.batchId);
      if (params.pharmacyId && batch.pharmacyId !== params.pharmacyId) {
        throw new ConflictException({
          code: 'CROSS_PHARMACY_FORBIDDEN',
          message: 'Reservation belongs to another pharmacy',
        });
      }

      const updatedRes = await client.reservation.updateMany({
        where: { id: reservation.id, status: 'ACTIVE' },
        data: { status: 'DISPENSED' },
      });

      if (updatedRes.count !== 1) {
        throw new ConflictException({
          code: 'RESERVATION_NOT_ACTIVE',
          message: 'Only ACTIVE reservations can be dispensed',
        });
      }

      const newOnHand = batch.quantityOnHand - reservation.quantity;
      const newReserved = batch.quantityReserved - reservation.quantity;
      if (newOnHand < 0 || newReserved < 0 || newReserved > newOnHand) {
        throw new ConflictException({
          code: 'STOCK_INVARIANT_VIOLATION',
          message: 'Dispensing would violate batch balance invariants',
        });
      }

      const nextStatus: BatchStatus = newOnHand === 0 ? 'DEPLETED' : batch.status;

      await client.batch.update({
        where: { id: batch.id },
        data: {
          quantityOnHand: newOnHand,
          quantityReserved: newReserved,
          status: nextStatus,
        },
      });

      await client.stockLedger.create({
        data: {
          batchId: batch.id,
          pharmacyId: batch.pharmacyId,
          movementType: 'DISPENSE',
          quantity: reservation.quantity,
          onHandDelta: -reservation.quantity,
          reservedDelta: -reservation.quantity,
          balanceOnHandAfter: newOnHand,
          balanceReservedAfter: newReserved,
          performedByUserId: params.actorUserId ?? null,
          prescriptionId:
            params.prescriptionId ?? reservation.prescriptionItem?.prescriptionId ?? null,
          reservationId: reservation.id,
          excursionEventId: params.excursionEventId ?? null,
          reason: params.reason,
        },
      });
    });
  }

  async adjustBatchStock(
    actor: AuthenticatedUser,
    batchId: string,
    dto: AdjustStockDto,
    tx?: Prisma.TransactionClient,
  ): Promise<BatchDto> {
    if (dto.delta === 0) {
      throw new BadRequestException({
        code: 'ZERO_ADJUSTMENT_NOT_ALLOWED',
        message: 'Stock adjustment delta must be non-zero',
      });
    }

    const existing = await this.prisma.batch.findUnique({
      where: { id: batchId },
      select: { id: true, pharmacyId: true, quantityOnHand: true, status: true },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'BATCH_NOT_FOUND',
        message: 'Batch not found',
      });
    }

    await this.accessPolicy.assertPharmacyScope(actor, existing.pharmacyId, {
      entityType: 'Batch',
      entityId: batchId,
    });

    await this.withTx(tx, async (client) => {
      const batch = await this.lockBatchForUpdate(client, batchId);
      const newOnHand = batch.quantityOnHand + dto.delta;

      if (newOnHand < batch.quantityReserved) {
        throw new ConflictException({
          code: 'ADJUSTMENT_BELOW_RESERVED',
          message: `Cannot adjust on-hand stock to ${newOnHand} because ${batch.quantityReserved} units are reserved`,
        });
      }

      const todayUtc = startOfUtcDay(new Date());
      let nextStatus: BatchStatus = batch.status;
      if (newOnHand === 0 && batch.status === 'AVAILABLE') {
        nextStatus = 'DEPLETED';
      } else if (
        newOnHand > 0 &&
        batch.status === 'DEPLETED' &&
        batch.expiryDate.getTime() > todayUtc.getTime()
      ) {
        nextStatus = 'AVAILABLE';
      }

      await client.batch.update({
        where: { id: batch.id },
        data: {
          quantityOnHand: newOnHand,
          status: nextStatus,
        },
      });

      await client.stockLedger.create({
        data: {
          batchId: batch.id,
          pharmacyId: batch.pharmacyId,
          movementType: 'ADJUST',
          quantity: Math.abs(dto.delta),
          onHandDelta: dto.delta,
          reservedDelta: 0,
          balanceOnHandAfter: newOnHand,
          balanceReservedAfter: batch.quantityReserved,
          performedByUserId: actor.sub,
          reason: dto.reason.trim(),
        },
      });
    });

    const updated = await this.getBatchById(actor, batchId);
    await this.auditService.log({
      actorUserId: actor.sub,
      actorRole: actor.role,
      pharmacyId: existing.pharmacyId,
      action: 'STOCK_ADJUSTED',
      entityType: 'Batch',
      entityId: batchId,
      before: { quantityOnHand: existing.quantityOnHand, status: existing.status },
      after: { quantityOnHand: updated.quantityOnHand, status: updated.status },
      metadata: { delta: dto.delta, reason: dto.reason.trim() },
    });

    return updated;
  }

  async discardBatch(
    actor: AuthenticatedUser,
    batchId: string,
    dto: DiscardBatchDto & { excursionEventId?: string | null },
    tx?: Prisma.TransactionClient,
  ): Promise<BatchDto> {
    const existing = await this.prisma.batch.findUnique({
      where: { id: batchId },
      select: { id: true, pharmacyId: true, quantityOnHand: true, status: true },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'BATCH_NOT_FOUND',
        message: 'Batch not found',
      });
    }

    await this.accessPolicy.assertPharmacyScope(actor, existing.pharmacyId, {
      entityType: 'Batch',
      entityId: batchId,
    });

    await this.withTx(tx, async (client) => {
      const batch = await this.lockBatchForUpdate(client, batchId);

      if (batch.quantityReserved > 0) {
        throw new ConflictException({
          code: 'BATCH_HAS_ACTIVE_RESERVATIONS',
          message: `Cannot discard batch while ${batch.quantityReserved} units remain reserved`,
        });
      }

      if (batch.quantityOnHand <= 0) {
        throw new BadRequestException({
          code: 'BATCH_ALREADY_EMPTY',
          message: 'Batch already has zero stock on hand',
        });
      }

      const discardedQty = batch.quantityOnHand;

      await client.batch.update({
        where: { id: batch.id },
        data: {
          quantityOnHand: 0,
          status: 'DEPLETED',
        },
      });

      await client.stockLedger.create({
        data: {
          batchId: batch.id,
          pharmacyId: batch.pharmacyId,
          movementType: 'DISCARD',
          quantity: discardedQty,
          onHandDelta: -discardedQty,
          reservedDelta: 0,
          balanceOnHandAfter: 0,
          balanceReservedAfter: 0,
          performedByUserId: actor.sub,
          excursionEventId: dto.excursionEventId ?? null,
          reason: dto.reason.trim(),
        },
      });
    });

    const updated = await this.getBatchById(actor, batchId);
    await this.auditService.log({
      actorUserId: actor.sub,
      actorRole: actor.role,
      pharmacyId: existing.pharmacyId,
      action: 'BATCH_DISCARDED',
      entityType: 'Batch',
      entityId: batchId,
      before: { quantityOnHand: existing.quantityOnHand, status: existing.status },
      after: { quantityOnHand: updated.quantityOnHand, status: updated.status },
      metadata: { reason: dto.reason.trim(), excursionEventId: dto.excursionEventId ?? null },
    });

    return updated;
  }

  /**
   * Locks and transitions every AVAILABLE batch in a refrigerator to QUARANTINED
   * inside the caller's PostgreSQL transaction so concurrent reservations cannot
   * touch compromised cold-chain stock.
   */
  async quarantineBatchesInRefrigerator(
    tx: Prisma.TransactionClient,
    refrigeratorId: string,
  ): Promise<
    Array<{
      id: string;
      pharmacyId: string;
      drugId: string;
      batchNumber: string;
      expiryDate: Date;
      quantityOnHand: number;
      quantityReserved: number;
      status: BatchStatus;
    }>
  > {
    const lockedBatches = await tx.$queryRaw<LockedBatchRow[]>(Prisma.sql`
      SELECT
        id,
        pharmacy_id AS "pharmacyId",
        drug_id AS "drugId",
        batch_number AS "batchNumber",
        expiry_date AS "expiryDate",
        quantity_on_hand AS "quantityOnHand",
        quantity_reserved AS "quantityReserved",
        status
      FROM batches
      WHERE refrigerator_id = ${refrigeratorId}::uuid
        AND status = 'AVAILABLE'::"BatchStatus"
      ORDER BY id ASC
      FOR UPDATE
    `);

    if (lockedBatches.length > 0) {
      await tx.batch.updateMany({
        where: { id: { in: lockedBatches.map((batch) => batch.id) } },
        data: { status: 'QUARANTINED' },
      });
    }

    return lockedBatches;
  }

  /**
   * Releases a QUARANTINED batch back to AVAILABLE (or EXPIRED/DEPLETED if no longer
   * dispensable) without altering quantities, and records a MongoDB audit entry.
   */
  async releaseQuarantinedBatch(
    actor: AuthenticatedUser,
    batchId: string,
    dto: { reason: string; excursionEventId?: string | null },
    tx?: Prisma.TransactionClient,
  ): Promise<BatchDto> {
    const existing = await this.prisma.batch.findUnique({
      where: { id: batchId },
      select: { id: true, pharmacyId: true, quantityOnHand: true, status: true },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'BATCH_NOT_FOUND',
        message: 'Batch not found',
      });
    }

    await this.accessPolicy.assertPharmacyScope(actor, existing.pharmacyId, {
      entityType: 'Batch',
      entityId: batchId,
    });

    await this.withTx(tx, async (client) => {
      const batch = await this.lockBatchForUpdate(client, batchId);

      if (batch.status !== 'QUARANTINED') {
        throw new ConflictException({
          code: 'INVALID_TRANSITION',
          message: `Only QUARANTINED batches can be released (current status: ${batch.status})`,
        });
      }

      const todayUtc = new Date();
      todayUtc.setUTCHours(0, 0, 0, 0);

      const nextStatus: BatchStatus =
        batch.quantityOnHand <= 0
          ? 'DEPLETED'
          : batch.expiryDate < todayUtc
            ? 'EXPIRED'
            : 'AVAILABLE';

      await client.batch.update({
        where: { id: batch.id },
        data: { status: nextStatus },
      });
    });

    const updated = await this.getBatchById(actor, batchId);
    await this.auditService.log({
      actorUserId: actor.sub,
      actorRole: actor.role,
      pharmacyId: existing.pharmacyId,
      action: 'BATCH_QUARANTINE_RELEASED',
      entityType: 'Batch',
      entityId: batchId,
      before: { status: existing.status },
      after: { status: updated.status },
      metadata: {
        reason: dto.reason.trim(),
        excursionEventId: dto.excursionEventId ?? null,
      },
    });

    return updated;
  }

  async getDrugStockOverview(
    actor: AuthenticatedUser,
    query: OverviewQueryDto,
  ): Promise<PaginatedOverviewResponseDto> {
    const pharmacyId = this.requireStaffPharmacyId(actor);
    await this.accessPolicy.assertPharmacyScope(actor, pharmacyId, {
      entityType: 'InventoryOverview',
      entityId: pharmacyId,
    });

    const drugWhere: Prisma.DrugWhereInput = { isActive: true };
    if (query.requiresColdChain !== undefined) {
      drugWhere.requiresColdChain = query.requiresColdChain;
    }
    if (query.search?.trim()) {
      const term = query.search.trim();
      drugWhere.OR = [
        { genericName: { contains: term, mode: 'insensitive' } },
        { sku: { contains: term, mode: 'insensitive' } },
      ];
    }

    const drugs = await this.prisma.drug.findMany({
      where: drugWhere,
      orderBy: [{ genericName: 'asc' }, { strength: 'asc' }],
    });

    const todayUtc = startOfUtcDay(new Date());
    const batches = await this.prisma.batch.findMany({
      where: {
        pharmacyId,
        drugId: { in: drugs.map((d) => d.id) },
      },
      select: {
        drugId: true,
        expiryDate: true,
        quantityOnHand: true,
        quantityReserved: true,
        status: true,
      },
    });

    const overviewItems: DrugStockOverviewItemDto[] = drugs
      .map((drug) => {
        const drugBatches = batches.filter((b) => b.drugId === drug.id);
        let totalOnHand = 0;
        let totalReserved = 0;
        let activeBatchCount = 0;
        let earliestExpiryDate: Date | null = null;

        for (const b of drugBatches) {
          totalOnHand += b.quantityOnHand;
          totalReserved += b.quantityReserved;
          if (b.status === 'AVAILABLE' && b.expiryDate.getTime() > todayUtc.getTime()) {
            activeBatchCount += 1;
            if (!earliestExpiryDate || b.expiryDate.getTime() < earliestExpiryDate.getTime()) {
              earliestExpiryDate = b.expiryDate;
            }
          }
        }

        const totalAvailable = drugBatches
          .filter((b) => b.status === 'AVAILABLE' && b.expiryDate.getTime() > todayUtc.getTime())
          .reduce((sum, b) => sum + (b.quantityOnHand - b.quantityReserved), 0);

        return {
          drugId: drug.id,
          sku: drug.sku,
          genericName: drug.genericName,
          form: drug.form,
          strength: drug.strength,
          unit: drug.unit,
          requiresColdChain: drug.requiresColdChain,
          isControlled: drug.isControlled,
          reorderLevel: drug.reorderLevel,
          totalOnHand,
          totalReserved,
          totalAvailable,
          isLowStock: totalAvailable < drug.reorderLevel,
          activeBatchCount,
          earliestExpiryDate,
        };
      })
      .filter((item) => (query.lowStockOnly ? item.isLowStock : true));

    const total = overviewItems.length;
    const start = (query.page - 1) * query.limit;
    const pagedItems = overviewItems.slice(start, start + query.limit);

    return {
      items: pagedItems,
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
      },
    };
  }

  async listBatches(
    actor: AuthenticatedUser,
    query: ListBatchesQueryDto,
  ): Promise<PaginatedBatchesResponseDto> {
    const pharmacyId = this.requireStaffPharmacyId(actor);
    await this.accessPolicy.assertPharmacyScope(actor, pharmacyId, {
      entityType: 'Batch',
      entityId: pharmacyId,
    });

    const where: Prisma.BatchWhereInput = { pharmacyId };
    if (query.drugId) where.drugId = query.drugId;
    if (query.status) where.status = query.status;
    if (query.expiringWithinDays !== undefined) {
      const todayUtc = startOfUtcDay(new Date());
      const horizon = addUtcDays(todayUtc, query.expiringWithinDays);
      where.expiryDate = {
        gt: todayUtc,
        lte: horizon,
      };
    }

    const skip = (query.page - 1) * query.limit;
    const [batches, total] = await Promise.all([
      this.prisma.batch.findMany({
        where,
        include: {
          drug: { select: { sku: true, genericName: true } },
          storageLocation: { select: { code: true } },
        },
        orderBy: [{ expiryDate: 'asc' }, { createdAt: 'desc' }],
        skip,
        take: query.limit,
      }),
      this.prisma.batch.count({ where }),
    ]);

    return {
      items: batches.map((b) => this.toBatchDto(b)),
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
      },
    };
  }

  async getBatchById(actor: AuthenticatedUser, batchId: string): Promise<BatchDto> {
    const batch = await this.prisma.batch.findUnique({
      where: { id: batchId },
      include: {
        drug: { select: { sku: true, genericName: true } },
        storageLocation: { select: { code: true } },
      },
    });
    if (!batch) {
      throw new NotFoundException({
        code: 'BATCH_NOT_FOUND',
        message: 'Batch not found',
      });
    }

    await this.accessPolicy.assertPharmacyScope(actor, batch.pharmacyId, {
      entityType: 'Batch',
      entityId: batch.id,
    });

    return this.toBatchDto(batch);
  }

  async listLedgerEntries(
    actor: AuthenticatedUser,
    query: ListLedgerQueryDto,
  ): Promise<PaginatedLedgerResponseDto> {
    const pharmacyId = this.requireStaffPharmacyId(actor);
    await this.accessPolicy.assertPharmacyScope(actor, pharmacyId, {
      entityType: 'StockLedger',
      entityId: pharmacyId,
    });

    const where: Prisma.StockLedgerWhereInput = { pharmacyId };
    if (query.batchId) where.batchId = query.batchId;
    if (query.movementType) where.movementType = query.movementType;
    if (query.prescriptionId) where.prescriptionId = query.prescriptionId;
    if (query.drugId) {
      where.batch = { drugId: query.drugId };
    }
    if (query.from || query.to) {
      where.createdAt = {
        ...(query.from ? { gte: new Date(`${query.from}T00:00:00.000Z`) } : {}),
        ...(query.to ? { lte: new Date(`${query.to}T23:59:59.999Z`) } : {}),
      };
    }

    const skip = (query.page - 1) * query.limit;
    const [entries, total] = await Promise.all([
      this.prisma.stockLedger.findMany({
        where,
        include: {
          batch: {
            select: {
              batchNumber: true,
              drugId: true,
              drug: { select: { genericName: true } },
            },
          },
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip,
        take: query.limit,
      }),
      this.prisma.stockLedger.count({ where }),
    ]);

    return {
      items: entries.map((entry): StockLedgerEntryDto => ({
        id: entry.id,
        batchId: entry.batchId,
        batchNumber: entry.batch.batchNumber,
        drugId: entry.batch.drugId,
        drugName: entry.batch.drug.genericName,
        pharmacyId: entry.pharmacyId,
        movementType: entry.movementType,
        quantity: entry.quantity,
        onHandDelta: entry.onHandDelta,
        reservedDelta: entry.reservedDelta,
        balanceOnHandAfter: entry.balanceOnHandAfter,
        balanceReservedAfter: entry.balanceReservedAfter,
        performedByUserId: entry.performedByUserId,
        prescriptionId: entry.prescriptionId,
        reservationId: entry.reservationId,
        excursionEventId: entry.excursionEventId,
        reason: entry.reason,
        createdAt: entry.createdAt,
      })),
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
      },
    };
  }

  private toBatchDto(batch: {
    id: string;
    pharmacyId: string;
    drugId: string;
    storageLocationId: string;
    refrigeratorId: string | null;
    batchNumber: string;
    manufacturedDate: Date | null;
    expiryDate: Date;
    quantityOnHand: number;
    quantityReserved: number;
    status: BatchStatus;
    createdAt: Date;
    updatedAt: Date;
    drug: { sku: string; genericName: string };
    storageLocation: { code: string };
  }): BatchDto {
    return {
      id: batch.id,
      pharmacyId: batch.pharmacyId,
      drugId: batch.drugId,
      drugSku: batch.drug.sku,
      drugName: batch.drug.genericName,
      storageLocationId: batch.storageLocationId,
      storageLocationCode: batch.storageLocation.code,
      refrigeratorId: batch.refrigeratorId,
      batchNumber: batch.batchNumber,
      manufacturedDate: batch.manufacturedDate,
      expiryDate: batch.expiryDate,
      quantityOnHand: batch.quantityOnHand,
      quantityReserved: batch.quantityReserved,
      availableQuantity: batch.quantityOnHand - batch.quantityReserved,
      status: batch.status,
      createdAt: batch.createdAt,
      updatedAt: batch.updatedAt,
    };
  }
}
