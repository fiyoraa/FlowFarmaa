import {
  BatchStatus,
  DrugForm,
  LedgerMovementType,
  NotificationType,
  PickupBookingStatus,
  PrescriptionStatus,
  ReservationStatus,
  StorageLocationType,
  UserRole,
  type Prisma,
} from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { buildSeedDataset } from '../../prisma/seed-data';

export interface InMemoryBatch {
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
}

export interface InMemoryDrug {
  id: string;
  sku: string;
  genericName: string;
  form: DrugForm;
  strength: string;
  unit: string;
  drugClass: string;
  isControlled: boolean;
  maxControlledQuantity: number | null;
  requiresColdChain: boolean;
  reorderLevel: number;
  unitPrice: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface InMemoryStockLedger {
  id: string;
  batchId: string;
  pharmacyId: string;
  movementType: LedgerMovementType;
  quantity: number;
  onHandDelta: number;
  reservedDelta: number;
  balanceOnHandAfter: number;
  balanceReservedAfter: number;
  performedByUserId: string | null;
  prescriptionId: string | null;
  reservationId: string | null;
  excursionEventId: string | null;
  reason: string;
  createdAt: Date;
}

export interface InMemoryReservation {
  id: string;
  prescriptionItemId: string;
  batchId: string;
  quantity: number;
  status: ReservationStatus;
  expiresAt: Date | null;
  releasedReason: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface InMemoryPrescription {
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
  submittedAt?: Date;
  verifiedAt?: Date | null;
  preparingAt?: Date | null;
  readyAt: Date | null;
  dispensedAt?: Date | null;
  expiresAt: Date;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface InMemoryPrescriptionItem {
  id: string;
  prescriptionId: string;
  drugId: string;
  dose?: string;
  frequency?: string;
  quantity: number;
  instructions?: string;
  createdAt?: Date;
}

export interface InMemoryPickupCounter {
  id: string;
  pharmacyId: string;
  code: string;
  name: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface InMemoryPickupSlot {
  id: string;
  counterId: string;
  slotDate: Date;
  startTime: Date;
  endTime: Date;
  capacity: number;
  booked: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface InMemoryPickupBooking {
  id: string;
  prescriptionId: string;
  slotId: string;
  patientId: string;
  bookingCode: string;
  status: PickupBookingStatus;
  isAtRisk: boolean;
  atRiskReason: string | null;
  checkedInAt: Date | null;
  completedAt: Date | null;
  cancelledAt: Date | null;
  cancelReason: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface InMemoryNotification {
  id: string;
  userId: string | null;
  pharmacyId: string | null;
  targetRole: UserRole | null;
  type: NotificationType;
  title: string;
  message: string;
  relatedEntityType: string | null;
  relatedEntityId: string | null;
  isRead: boolean;
  readAt: Date | null;
  createdAt: Date;
}

function toDateOnly(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

export interface TxContext {
  heldLocks: Map<string, () => void>;
  undoStack: Array<() => void>;
}

export interface DrugWhereFilter {
  id?: string | { in: string[] };
  isActive?: boolean;
  isControlled?: boolean;
  requiresColdChain?: boolean;
  OR?: Array<{
    genericName?: { contains: string };
    sku?: { contains: string };
    drugClass?: { contains: string };
  }>;
}

export interface PatientWhereFilter {
  OR?: Array<{
    medicalRecordNumber?: { contains: string };
    fullName?: { contains: string };
  }>;
}

export interface PrescriptionWhereFilter {
  pharmacyId?: string;
  patientId?: string;
  doctorId?: string;
  status?: PrescriptionStatus | { in: PrescriptionStatus[] };
  isCompounded?: boolean;
  expiresAt?: { lte?: Date };
  readyAt?: { not: null };
  controlledApprovedById?: { not: null };
  dispensedAt?: { gte?: Date };
}

export interface PickupBookingWhereFilter {
  id?: string | { in: string[] };
  patientId?: string;
  prescriptionId?: string | { in: string[] };
  status?: PickupBookingStatus | { in: PickupBookingStatus[] };
  slot?: {
    counter?: { pharmacyId?: string };
    endTime?: { lte?: Date };
  };
}

export interface BatchWhereFilter {
  pharmacyId?: string;
  drugId?: string | { in: string[] };
  refrigeratorId?: string | { in: string[] };
  status?: BatchStatus;
  expiryDate?: { gt?: Date; lte?: Date };
}

export interface LedgerWhereFilter {
  pharmacyId?: string;
  batchId?: string;
  movementType?: LedgerMovementType;
  prescriptionId?: string;
  batch?: { drugId?: string };
  createdAt?: { gte?: Date; lte?: Date };
}

/**
 * In-memory transactional Prisma test double that simulates PostgreSQL
 * row-level `FOR UPDATE` locks and transaction rollbacks for fast, deterministic
 * unit, concurrency, and API tests when local PostgreSQL is unavailable.
 */
export function createInMemoryInventoryDb(
  referenceDate: Date = new Date('2026-12-07T00:00:00.000Z'),
) {
  const seed = buildSeedDataset(referenceDate);
  const now = new Date(referenceDate);

  const pharmacies = seed.pharmacies.map((p) => ({
    ...p,
    nonCompoundedTargetMinutes: 30,
    compoundedTargetMinutes: 60,
    prescriptionValidityDays: 3,
    readyHoldHours: 24,
    minRemainingShelfLifeDays: 30,
    cancelCutoffMinutes: 30,
    isActive: true,
    createdAt: now,
    updatedAt: now,
  }));

  const users = seed.users.map((u) => ({ ...u, isActive: true }));
  const patients = seed.patients.map((p) => ({
    ...p,
    createdAt: now,
    updatedAt: now,
  }));
  const patientAllergies = seed.patientAllergies.map((a) => ({ ...a, createdAt: now }));
  const drugInteractions = seed.drugInteractions.map((i) => ({ ...i, createdAt: now }));
  const pickupCounters: InMemoryPickupCounter[] = seed.pickupCounters.map((c) => ({
    ...c,
    isActive: true,
    createdAt: now,
    updatedAt: now,
  }));
  const pickupSlots: InMemoryPickupSlot[] = seed.pickupSlots.map((s) => ({
    ...s,
    isActive: true,
    createdAt: now,
    updatedAt: now,
  }));
  const pickupBookings: InMemoryPickupBooking[] = [];

  const drugs: InMemoryDrug[] = seed.drugs.map((d) => ({
    ...d,
    isActive: true,
    createdAt: now,
    updatedAt: now,
  }));

  const storageLocations = seed.storageLocations.map((l) => ({
    ...l,
    locationType: l.locationType as StorageLocationType,
    createdAt: now,
    updatedAt: now,
  }));

  const refrigerators = seed.refrigerators.map((r) => ({
    ...r,
    isActive: true,
    createdAt: now,
    updatedAt: now,
  }));

  const batches: InMemoryBatch[] = seed.batches.map((b) => ({
    ...b,
    createdAt: now,
    updatedAt: now,
  }));

  const stockLedgers: InMemoryStockLedger[] = seed.stockLedgers.map((l) => ({
    ...l,
    prescriptionId: null,
    reservationId: null,
    excursionEventId: null,
    createdAt: now,
  }));

  const reservations: InMemoryReservation[] = [];
  const prescriptions: InMemoryPrescription[] = [];
  const prescriptionItems: InMemoryPrescriptionItem[] = [];
  const prescriptionStatusHistory: Array<{
    id: string;
    prescriptionId: string;
    fromStatus: PrescriptionStatus | null;
    toStatus: PrescriptionStatus;
    changedByUserId: string | null;
    reason: string | null;
    changedAt: Date;
  }> = [];
  const notifications: InMemoryNotification[] = [];
  const refreshTokens: Array<{
    id: string;
    userId: string;
    tokenHash: string;
    expiresAt: Date;
    revokedAt: Date | null;
    replacedByTokenHash: string | null;
  }> = [];

  // Per-batch async mutex implementing PostgreSQL row-level `FOR UPDATE` locking
  const batchLockTail = new Map<string, Promise<void>>();

  async function acquireBatchLock(ctx: TxContext | null, batchId: string): Promise<void> {
    if (!ctx) return;
    if (ctx.heldLocks.has(batchId)) return;

    const prev = batchLockTail.get(batchId) ?? Promise.resolve();
    let releaseFn!: () => void;
    const current = new Promise<void>((resolve) => {
      releaseFn = resolve;
    });
    batchLockTail.set(
      batchId,
      prev.then(() => current),
    );
    await prev;
    ctx.heldLocks.set(batchId, releaseFn);
  }

  function releaseAllLocks(ctx: TxContext): void {
    for (const release of ctx.heldLocks.values()) {
      release();
    }
    ctx.heldLocks.clear();
  }

  function filterDrugs(where?: DrugWhereFilter): InMemoryDrug[] {
    return drugs.filter((d) => {
      if (where?.id) {
        if (typeof where.id === 'string') {
          if (d.id !== where.id) return false;
        } else if (!where.id.in.includes(d.id)) {
          return false;
        }
      }
      if (where?.isActive !== undefined && d.isActive !== where.isActive) return false;
      if (where?.isControlled !== undefined && d.isControlled !== where.isControlled) return false;
      if (
        where?.requiresColdChain !== undefined &&
        d.requiresColdChain !== where.requiresColdChain
      ) {
        return false;
      }
      if (where?.OR?.length) {
        const term = (
          where.OR[0]?.genericName?.contains ??
          where.OR[0]?.sku?.contains ??
          ''
        ).toLowerCase();
        if (
          !d.genericName.toLowerCase().includes(term) &&
          !d.sku.toLowerCase().includes(term) &&
          !d.drugClass.toLowerCase().includes(term)
        ) {
          return false;
        }
      }
      return true;
    });
  }

  function filterPatients(where?: PatientWhereFilter) {
    return patients.filter((p) => {
      if (where?.OR?.length) {
        const term = (
          where.OR[0]?.medicalRecordNumber?.contains ??
          where.OR[0]?.fullName?.contains ??
          ''
        ).toLowerCase();
        if (
          !p.medicalRecordNumber.toLowerCase().includes(term) &&
          !p.fullName.toLowerCase().includes(term)
        ) {
          return false;
        }
      }
      return true;
    });
  }

  function filterPrescriptions(where?: PrescriptionWhereFilter): InMemoryPrescription[] {
    return prescriptions.filter((p) => {
      if (where?.pharmacyId && p.pharmacyId !== where.pharmacyId) return false;
      if (where?.patientId && p.patientId !== where.patientId) return false;
      if (where?.doctorId && p.doctorId !== where.doctorId) return false;
      if (where?.isCompounded !== undefined && p.isCompounded !== where.isCompounded) return false;
      if (where?.status) {
        if (typeof where.status === 'string') {
          if (p.status !== where.status) return false;
        } else if (!where.status.in.includes(p.status)) {
          return false;
        }
      }
      if (where?.expiresAt?.lte && p.expiresAt.getTime() > where.expiresAt.lte.getTime()) {
        return false;
      }
      if (where?.readyAt?.not === null && p.readyAt === null) {
        return false;
      }
      if (where?.controlledApprovedById?.not === null && !p.controlledApprovedById) {
        return false;
      }
      if (where?.dispensedAt?.gte) {
        if (!p.dispensedAt || p.dispensedAt.getTime() < where.dispensedAt.gte.getTime()) {
          return false;
        }
      }
      return true;
    });
  }

  function filterBookings(where?: PickupBookingWhereFilter): InMemoryPickupBooking[] {
    return pickupBookings.filter((b) => {
      if (where?.id) {
        if (typeof where.id === 'string') {
          if (b.id !== where.id) return false;
        } else if (!where.id.in.includes(b.id)) {
          return false;
        }
      }
      if (where?.patientId && b.patientId !== where.patientId) return false;
      if (where?.prescriptionId) {
        if (typeof where.prescriptionId === 'string') {
          if (b.prescriptionId !== where.prescriptionId) return false;
        } else if (!where.prescriptionId.in.includes(b.prescriptionId)) {
          return false;
        }
      }
      if (where?.status) {
        if (typeof where.status === 'string') {
          if (b.status !== where.status) return false;
        } else if (!where.status.in.includes(b.status)) {
          return false;
        }
      }
      if (where?.slot?.counter?.pharmacyId) {
        const slot = pickupSlots.find((s) => s.id === b.slotId);
        const counter = slot ? pickupCounters.find((c) => c.id === slot.counterId) : null;
        if (!counter || counter.pharmacyId !== where.slot.counter.pharmacyId) return false;
      }
      if (where?.slot?.endTime?.lte) {
        const slot = pickupSlots.find((s) => s.id === b.slotId);
        if (!slot || slot.endTime.getTime() > where.slot.endTime.lte.getTime()) return false;
      }
      return true;
    });
  }

  function enrichPrescription(p: InMemoryPrescription) {
    const pharmacy = pharmacies.find((ph) => ph.id === p.pharmacyId)!;
    const patient = patients.find((pt) => pt.id === p.patientId)!;
    const allergies = patientAllergies.filter((a) => a.patientId === patient.id);
    const items = prescriptionItems
      .filter((i) => i.prescriptionId === p.id)
      .map((i) => {
        const drug = drugs.find((d) => d.id === i.drugId)!;
        const itemReservations = reservations
          .filter((r) => r.prescriptionItemId === i.id)
          .map((r) => ({
            ...r,
            batch: batches.find((b) => b.id === r.batchId) ?? null,
          }));
        return {
          ...i,
          drug,
          reservations: itemReservations,
        };
      });
    const history = prescriptionStatusHistory
      .filter((h) => h.prescriptionId === p.id)
      .sort((a, b) => a.changedAt.getTime() - b.changedAt.getTime());

    return {
      ...p,
      pharmacy,
      patient: { ...patient, allergies },
      items,
      statusHistory: history,
    };
  }

  function enrichBooking(b: InMemoryPickupBooking) {
    const prescription = prescriptions.find((p) => p.id === b.prescriptionId)!;
    const slot = pickupSlots.find((s) => s.id === b.slotId)!;
    const counter = pickupCounters.find((c) => c.id === slot.counterId)!;
    const pharmacy = pharmacies.find((ph) => ph.id === counter.pharmacyId)!;
    return {
      ...b,
      prescription,
      slot: {
        ...slot,
        counter: {
          ...counter,
          pharmacy,
        },
      },
    };
  }

  function filterBatches(where?: BatchWhereFilter): InMemoryBatch[] {
    return batches.filter((b) => {
      if (where?.pharmacyId && b.pharmacyId !== where.pharmacyId) return false;
      if (where?.drugId) {
        if (typeof where.drugId === 'string') {
          if (b.drugId !== where.drugId) return false;
        } else if (!where.drugId.in.includes(b.drugId)) {
          return false;
        }
      }
      if (where?.refrigeratorId) {
        if (typeof where.refrigeratorId === 'string') {
          if (b.refrigeratorId !== where.refrigeratorId) return false;
        } else if (!b.refrigeratorId || !where.refrigeratorId.in.includes(b.refrigeratorId)) {
          return false;
        }
      }
      if (where?.status && b.status !== where.status) return false;
      if (where?.expiryDate) {
        const exp = toDateOnly(b.expiryDate).getTime();
        if (where.expiryDate.gt && exp <= toDateOnly(where.expiryDate.gt).getTime()) {
          return false;
        }
        if (where.expiryDate.lte && exp > toDateOnly(where.expiryDate.lte).getTime()) {
          return false;
        }
      }
      return true;
    });
  }

  function filterStockLedgers(where?: LedgerWhereFilter): InMemoryStockLedger[] {
    return stockLedgers.filter((entry) => {
      if (where?.pharmacyId && entry.pharmacyId !== where.pharmacyId) return false;
      if (where?.batchId && entry.batchId !== where.batchId) return false;
      if (where?.movementType && entry.movementType !== where.movementType) return false;
      if (where?.prescriptionId && entry.prescriptionId !== where.prescriptionId) return false;
      if (where?.batch?.drugId) {
        const b = batches.find((row) => row.id === entry.batchId);
        if (!b || b.drugId !== where.batch.drugId) return false;
      }
      if (where?.createdAt?.gte && entry.createdAt < where.createdAt.gte) return false;
      if (where?.createdAt?.lte && entry.createdAt > where.createdAt.lte) return false;
      return true;
    });
  }

  function buildScopedClient(ctx: TxContext | null) {
    const models = {
      $executeRaw: async (query: Prisma.Sql): Promise<number> => {
        const sqlText = query.strings.join('?');
        const slotId = String(query.values[0]);

        if (sqlText.includes('UPDATE pickup_slots') && sqlText.includes('booked = booked + 1')) {
          await acquireBatchLock(ctx, `slot:${slotId}`);
          const slot = pickupSlots.find((s) => s.id === slotId);
          if (!slot || !slot.isActive || slot.booked >= slot.capacity) {
            return 0;
          }
          const prevBooked = slot.booked;
          slot.booked += 1;
          slot.updatedAt = new Date();
          ctx?.undoStack.push(() => {
            slot.booked = prevBooked;
          });
          return 1;
        }

        if (sqlText.includes('UPDATE pickup_slots') && sqlText.includes('booked = booked - 1')) {
          await acquireBatchLock(ctx, `slot:${slotId}`);
          const slot = pickupSlots.find((s) => s.id === slotId);
          if (!slot || slot.booked <= 0) {
            return 0;
          }
          const prevBooked = slot.booked;
          slot.booked -= 1;
          slot.updatedAt = new Date();
          ctx?.undoStack.push(() => {
            slot.booked = prevBooked;
          });
          return 1;
        }

        throw new Error(`Unsupported $executeRaw in test harness: ${sqlText}`);
      },

      $queryRaw: async <T = unknown>(query: Prisma.Sql): Promise<T> => {
        const sqlText = query.strings.join('?');
        const values = query.values;

        if (sqlText.includes('ORDER BY expiry_date ASC, id ASC')) {
          const pharmacyId = String(values[0]);
          const drugId = String(values[1]);
          const minEligibleDate = toDateOnly(new Date(values[2] as Date | string));

          // Identify candidate rows in deterministic FEFO order, then acquire row locks one-by-one.
          const candidateIds = batches
            .filter(
              (b) =>
                b.pharmacyId === pharmacyId &&
                b.drugId === drugId &&
                b.status === 'AVAILABLE' &&
                toDateOnly(b.expiryDate).getTime() >= minEligibleDate.getTime() &&
                b.quantityOnHand - b.quantityReserved > 0,
            )
            .sort((a, b) => {
              const diff = a.expiryDate.getTime() - b.expiryDate.getTime();
              return diff !== 0 ? diff : a.id.localeCompare(b.id);
            })
            .map((b) => b.id);

          for (const id of candidateIds) {
            await acquireBatchLock(ctx, id);
          }

          // Re-evaluate after acquiring locks (matching PostgreSQL READ COMMITTED FOR UPDATE behavior)
          const lockedRows = batches
            .filter(
              (b) =>
                b.pharmacyId === pharmacyId &&
                b.drugId === drugId &&
                b.status === 'AVAILABLE' &&
                toDateOnly(b.expiryDate).getTime() >= minEligibleDate.getTime() &&
                b.quantityOnHand - b.quantityReserved > 0,
            )
            .sort((a, b) => {
              const diff = a.expiryDate.getTime() - b.expiryDate.getTime();
              return diff !== 0 ? diff : a.id.localeCompare(b.id);
            })
            .map((b) => ({
              id: b.id,
              pharmacyId: b.pharmacyId,
              drugId: b.drugId,
              batchNumber: b.batchNumber,
              expiryDate: new Date(b.expiryDate),
              quantityOnHand: b.quantityOnHand,
              quantityReserved: b.quantityReserved,
              status: b.status,
            }));

          return lockedRows as unknown as T;
        }

        if (sqlText.includes('FROM batches') && sqlText.includes('WHERE refrigerator_id =')) {
          const refrigeratorId = String(values[0]);
          const candidateIds = batches
            .filter((b) => b.refrigeratorId === refrigeratorId && b.status === 'AVAILABLE')
            .sort((a, b) => a.id.localeCompare(b.id))
            .map((b) => b.id);

          for (const id of candidateIds) {
            await acquireBatchLock(ctx, id);
          }

          const lockedRows = batches
            .filter((b) => b.refrigeratorId === refrigeratorId && b.status === 'AVAILABLE')
            .sort((a, b) => a.id.localeCompare(b.id))
            .map((b) => ({
              id: b.id,
              pharmacyId: b.pharmacyId,
              drugId: b.drugId,
              batchNumber: b.batchNumber,
              expiryDate: new Date(b.expiryDate),
              quantityOnHand: b.quantityOnHand,
              quantityReserved: b.quantityReserved,
              status: b.status,
            }));

          return lockedRows as unknown as T;
        }

        if (sqlText.includes('FROM batches') && sqlText.includes('WHERE id =')) {
          const batchId = String(values[0]);
          await acquireBatchLock(ctx, batchId);
          const b = batches.find((row) => row.id === batchId);
          if (!b) return [] as unknown as T;
          return [
            {
              id: b.id,
              pharmacyId: b.pharmacyId,
              drugId: b.drugId,
              batchNumber: b.batchNumber,
              expiryDate: new Date(b.expiryDate),
              quantityOnHand: b.quantityOnHand,
              quantityReserved: b.quantityReserved,
              status: b.status,
            },
          ] as unknown as T;
        }

        if (sqlText.includes('FROM prescriptions') && sqlText.includes('PERCENTILE_CONT(0.9)')) {
          const pharmacyId = String(values[0]);
          const since = new Date(values[1] as Date | string);
          const computeP90 = (sorted: number[]): number | null => {
            if (sorted.length === 0) return null;
            if (sorted.length === 1) return Number(sorted[0]!.toFixed(2));
            const pos = 0.9 * (sorted.length - 1);
            const lo = Math.floor(pos);
            const hi = Math.ceil(pos);
            const val = sorted[lo]! + (sorted[hi]! - sorted[lo]!) * (pos - lo);
            return Number(val.toFixed(2));
          };

          const matching = prescriptions.filter(
            (p) =>
              p.pharmacyId === pharmacyId &&
              p.status === 'DISPENSED' &&
              p.dispensedAt &&
              p.submittedAt &&
              p.dispensedAt.getTime() >= since.getTime(),
          );

          if (sqlText.includes('GROUP BY 1, 2')) {
            const grouped = new Map<
              string,
              { date: string; isCompounded: boolean; waits: number[] }
            >();
            for (const p of matching) {
              const date = p.dispensedAt!.toISOString().slice(0, 10);
              const key = `${date}|${p.isCompounded}`;
              const bucket = grouped.get(key) ?? { date, isCompounded: p.isCompounded, waits: [] };
              const waitMin = (p.dispensedAt!.getTime() - p.submittedAt!.getTime()) / 60_000;
              bucket.waits.push(waitMin);
              grouped.set(key, bucket);
            }
            const rows = Array.from(grouped.values())
              .sort((a, b) => a.date.localeCompare(b.date))
              .map((g) => {
                const sorted = [...g.waits].sort((x, y) => x - y);
                const avg = sorted.reduce((acc, v) => acc + v, 0) / sorted.length;
                return {
                  date: g.date,
                  isCompounded: g.isCompounded,
                  dispensedCount: sorted.length,
                  avgMinutes: Number(avg.toFixed(2)),
                  p90Minutes: computeP90(sorted),
                };
              });
            return rows as unknown as T;
          }

          const allWaits = matching
            .map((p) => (p.dispensedAt!.getTime() - p.submittedAt!.getTime()) / 60_000)
            .sort((a, b) => a - b);
          if (allWaits.length === 0) {
            return [{ overallAvgMinutes: null, overallP90Minutes: null }] as unknown as T;
          }
          const avgAll = allWaits.reduce((acc, v) => acc + v, 0) / allWaits.length;
          return [
            {
              overallAvgMinutes: Number(avgAll.toFixed(2)),
              overallP90Minutes: computeP90(allWaits),
            },
          ] as unknown as T;
        }

        if (sqlText.includes('FROM prescriptions') && sqlText.includes('GROUP BY status')) {
          const pharmacyId = String(values[0]);
          const counts = new Map<PrescriptionStatus, number>();
          for (const p of prescriptions) {
            if (p.pharmacyId !== pharmacyId) continue;
            counts.set(p.status, (counts.get(p.status) ?? 0) + 1);
          }
          return Array.from(counts.entries()).map(([status, count]) => ({
            status,
            count,
          })) as unknown as T;
        }

        if (sqlText.includes('FROM stock_ledger sl') && sqlText.includes('LIMIT 10')) {
          const pharmacyId = String(values[0]);
          const since = new Date(values[1] as Date | string);
          const agg = new Map<
            string,
            {
              drugId: string;
              sku: string;
              genericName: string;
              totalUnitsDispensed: number;
              dispenseMovementCount: number;
            }
          >();
          for (const entry of stockLedgers) {
            if (
              entry.pharmacyId !== pharmacyId ||
              entry.movementType !== 'DISPENSE' ||
              entry.createdAt.getTime() < since.getTime()
            ) {
              continue;
            }
            const batch = batches.find((b) => b.id === entry.batchId);
            const drug = batch ? drugs.find((d) => d.id === batch.drugId) : null;
            if (!drug) continue;
            const cur = agg.get(drug.id) ?? {
              drugId: drug.id,
              sku: drug.sku,
              genericName: drug.genericName,
              totalUnitsDispensed: 0,
              dispenseMovementCount: 0,
            };
            cur.totalUnitsDispensed += entry.quantity;
            cur.dispenseMovementCount += 1;
            agg.set(drug.id, cur);
          }
          return Array.from(agg.values())
            .sort(
              (a, b) =>
                b.totalUnitsDispensed - a.totalUnitsDispensed ||
                a.genericName.localeCompare(b.genericName),
            )
            .slice(0, 10) as unknown as T;
        }

        if (
          sqlText.includes('FROM stock_ledger sl') &&
          sqlText.includes('d.is_controlled = true')
        ) {
          const pharmacyId = String(values[0]);
          const since = new Date(values[1] as Date | string);
          const agg = new Map<
            LedgerMovementType,
            { movementType: LedgerMovementType; totalQuantity: number; entryCount: number }
          >();
          for (const entry of stockLedgers) {
            if (entry.pharmacyId !== pharmacyId || entry.createdAt.getTime() < since.getTime()) {
              continue;
            }
            const batch = batches.find((b) => b.id === entry.batchId);
            const drug = batch ? drugs.find((d) => d.id === batch.drugId) : null;
            if (!drug?.isControlled) continue;
            const cur = agg.get(entry.movementType) ?? {
              movementType: entry.movementType,
              totalQuantity: 0,
              entryCount: 0,
            };
            cur.totalQuantity += entry.quantity;
            cur.entryCount += 1;
            agg.set(entry.movementType, cur);
          }
          return Array.from(agg.values()).sort((a, b) =>
            a.movementType.localeCompare(b.movementType),
          ) as unknown as T;
        }

        if (sqlText.includes('FROM pickup_slots ps')) {
          const pharmacyId = String(values[0]);
          const sinceDate = toDateOnly(new Date(values[1] as Date | string));
          let totalCapacity = 0;
          let totalBooked = 0;
          for (const slot of pickupSlots) {
            const counter = pickupCounters.find((c) => c.id === slot.counterId);
            if (!counter || counter.pharmacyId !== pharmacyId) continue;
            if (toDateOnly(slot.slotDate).getTime() < sinceDate.getTime()) continue;
            totalCapacity += slot.capacity;
            totalBooked += slot.booked;
          }
          return [{ totalCapacity, totalBooked }] as unknown as T;
        }

        if (sqlText.includes('FROM pickup_bookings pb')) {
          const pharmacyId = String(values[0]);
          const since = new Date(values[1] as Date | string);
          const counts = new Map<PickupBookingStatus, number>();
          for (const booking of pickupBookings) {
            const slot = pickupSlots.find((s) => s.id === booking.slotId);
            const counter = slot ? pickupCounters.find((c) => c.id === slot.counterId) : null;
            if (!counter || counter.pharmacyId !== pharmacyId) continue;
            if (booking.createdAt.getTime() < since.getTime()) continue;
            counts.set(booking.status, (counts.get(booking.status) ?? 0) + 1);
          }
          return Array.from(counts.entries()).map(([status, count]) => ({
            status,
            count,
          })) as unknown as T;
        }

        throw new Error(`Unsupported $queryRaw in test harness: ${sqlText}`);
      },

      pharmacy: {
        findUnique: async (args: { where: { id: string } }) =>
          pharmacies.find((p) => p.id === args.where.id) ?? null,
        findMany: async (args?: { where?: { isActive?: boolean } }) =>
          pharmacies.filter((p) =>
            args?.where?.isActive === undefined ? true : p.isActive === args.where.isActive,
          ),
      },

      patient: {
        findUnique: async (args: { where: { id?: string; medicalRecordNumber?: string } }) => {
          const found = args.where.id
            ? patients.find((p) => p.id === args.where.id)
            : patients.find((p) => p.medicalRecordNumber === args.where.medicalRecordNumber);
          if (!found) return null;
          return {
            ...found,
            allergies: patientAllergies.filter((a) => a.patientId === found.id),
          };
        },
        findMany: async (args?: { where?: PatientWhereFilter; skip?: number; take?: number }) => {
          const sorted = [...filterPatients(args?.where)].sort((a, b) =>
            a.medicalRecordNumber.localeCompare(b.medicalRecordNumber),
          );
          const skip = args?.skip ?? 0;
          const take = args?.take ?? sorted.length;
          return sorted.slice(skip, skip + take).map((p) => ({
            ...p,
            allergies: patientAllergies.filter((a) => a.patientId === p.id),
          }));
        },
        count: async (args?: { where?: PatientWhereFilter }) => filterPatients(args?.where).length,
      },

      drugInteraction: {
        findMany: async (args?: {
          where?: { OR?: Array<{ drugAId: string; drugBId: string }> };
        }) => {
          if (!args?.where?.OR?.length) return drugInteractions;
          return drugInteractions.filter((inter) =>
            args.where!.OR!.some(
              (pair) => pair.drugAId === inter.drugAId && pair.drugBId === inter.drugBId,
            ),
          );
        },
      },

      user: {
        findUnique: async (args: { where: { id?: string; email?: string } }) => {
          const found = args.where.id
            ? users.find((u) => u.id === args.where.id)
            : users.find((u) => u.email === args.where.email);
          if (!found) return null;
          const patient = patients.find((p) => p.userId === found.id);
          return {
            ...found,
            patientProfile: patient
              ? { id: patient.id, medicalRecordNumber: patient.medicalRecordNumber }
              : null,
          };
        },
        findMany: async (args?: {
          where?: {
            pharmacyId?: string;
            role?: UserRole | { in: UserRole[] };
            isActive?: boolean;
          };
        }) =>
          users.filter((u) => {
            if (args?.where?.pharmacyId !== undefined && u.pharmacyId !== args.where.pharmacyId) {
              return false;
            }
            if (args?.where?.isActive !== undefined && u.isActive !== args.where.isActive) {
              return false;
            }
            if (args?.where?.role) {
              if (typeof args.where.role === 'string') {
                if (u.role !== args.where.role) return false;
              } else if (!args.where.role.in.includes(u.role)) {
                return false;
              }
            }
            return true;
          }),
      },

      refreshToken: {
        create: async (args: { data: { userId: string; tokenHash: string; expiresAt: Date } }) => {
          const token = {
            id: randomUUID(),
            userId: args.data.userId,
            tokenHash: args.data.tokenHash,
            expiresAt: args.data.expiresAt,
            revokedAt: null,
            replacedByTokenHash: null,
          };
          refreshTokens.push(token);
          return token;
        },
      },

      drug: {
        findUnique: async (args: { where: { id?: string; sku?: string } }) => {
          if (args.where.id) return drugs.find((d) => d.id === args.where.id) ?? null;
          if (args.where.sku) return drugs.find((d) => d.sku === args.where.sku) ?? null;
          return null;
        },
        findFirst: async (args: {
          where: { genericName?: string; form?: DrugForm; strength?: string };
        }) => {
          return (
            drugs.find(
              (d) =>
                (args.where.genericName === undefined ||
                  d.genericName === args.where.genericName) &&
                (args.where.form === undefined || d.form === args.where.form) &&
                (args.where.strength === undefined || d.strength === args.where.strength),
            ) ?? null
          );
        },
        findMany: async (args?: { where?: DrugWhereFilter; skip?: number; take?: number }) => {
          const sorted = [...filterDrugs(args?.where)].sort((a, b) =>
            a.genericName.localeCompare(b.genericName),
          );
          const skip = args?.skip ?? 0;
          const take = args?.take ?? sorted.length;
          return sorted.slice(skip, skip + take);
        },
        count: async (args?: { where?: DrugWhereFilter }) => filterDrugs(args?.where).length,
        create: async (args: {
          data: Omit<InMemoryDrug, 'id' | 'isActive' | 'createdAt' | 'updatedAt'>;
        }) => {
          const created: InMemoryDrug = {
            id: randomUUID(),
            isActive: true,
            createdAt: new Date(),
            updatedAt: new Date(),
            ...args.data,
          };
          drugs.push(created);
          return created;
        },
        update: async (args: { where: { id: string }; data: Partial<InMemoryDrug> }) => {
          const found = drugs.find((d) => d.id === args.where.id);
          if (!found) throw new Error('Drug not found');
          Object.assign(found, args.data, { updatedAt: new Date() });
          return found;
        },
      },

      storageLocation: {
        findUnique: async (args: { where: { id: string } }) =>
          storageLocations.find((s) => s.id === args.where.id) ?? null,
        findMany: async (args?: { where?: { pharmacyId?: string } }) =>
          storageLocations
            .filter((s) => !args?.where?.pharmacyId || s.pharmacyId === args.where.pharmacyId)
            .map((s) => ({
              ...s,
              refrigerator: refrigerators.find((r) => r.storageLocationId === s.id) ?? null,
            })),
        create: async (args: {
          data: {
            pharmacyId: string;
            code: string;
            name: string;
            locationType: StorageLocationType;
          };
        }) => {
          const created = {
            id: randomUUID(),
            pharmacyId: args.data.pharmacyId,
            code: args.data.code,
            name: args.data.name,
            locationType: args.data.locationType,
            isActive: true,
            createdAt: new Date(),
            updatedAt: new Date(),
          };
          storageLocations.push(created);
          ctx?.undoStack.push(() => {
            const idx = storageLocations.findIndex((s) => s.id === created.id);
            if (idx >= 0) storageLocations.splice(idx, 1);
          });
          return created;
        },
      },

      refrigerator: {
        findUnique: async (args: { where: { id: string } }) =>
          refrigerators.find((r) => r.id === args.where.id) ?? null,
        findFirst: async (args?: {
          where?: { sensorApiKeyHash?: string; isActive?: boolean; code?: string };
        }) =>
          refrigerators.find(
            (r) =>
              (args?.where?.sensorApiKeyHash === undefined ||
                r.sensorApiKeyHash === args.where.sensorApiKeyHash) &&
              (args?.where?.isActive === undefined || r.isActive === args.where.isActive) &&
              (args?.where?.code === undefined || r.code === args.where.code),
          ) ?? null,
        findMany: async (args?: {
          where?: { pharmacyId?: string; id?: string | { in: string[] } };
        }) =>
          refrigerators
            .filter((r) => {
              if (args?.where?.pharmacyId && r.pharmacyId !== args.where.pharmacyId) return false;
              if (args?.where?.id) {
                if (typeof args.where.id === 'string') {
                  if (r.id !== args.where.id) return false;
                } else if (!args.where.id.in.includes(r.id)) {
                  return false;
                }
              }
              return true;
            })
            .sort((a, b) => a.code.localeCompare(b.code)),
        create: async (args: {
          data: {
            pharmacyId: string;
            storageLocationId: string;
            code: string;
            name: string;
            minTempCelsius: number;
            maxTempCelsius: number;
            maxExcursionMinutes: number;
            sensorApiKeyHash: string;
            isActive?: boolean;
          };
        }) => {
          const created = {
            id: randomUUID(),
            pharmacyId: args.data.pharmacyId,
            storageLocationId: args.data.storageLocationId,
            code: args.data.code,
            name: args.data.name,
            minTempCelsius: String(args.data.minTempCelsius),
            maxTempCelsius: String(args.data.maxTempCelsius),
            maxExcursionMinutes: args.data.maxExcursionMinutes,
            sensorApiKeyHash: args.data.sensorApiKeyHash,
            isActive: args.data.isActive ?? true,
            createdAt: new Date(),
            updatedAt: new Date(),
          };
          refrigerators.push(created);
          ctx?.undoStack.push(() => {
            const idx = refrigerators.findIndex((r) => r.id === created.id);
            if (idx >= 0) refrigerators.splice(idx, 1);
          });
          return created;
        },
      },

      batch: {
        findUnique: async (args: { where: { id: string }; include?: unknown }) => {
          const b = batches.find((row) => row.id === args.where.id);
          if (!b) return null;
          const drug = drugs.find((d) => d.id === b.drugId)!;
          const storageLocation = storageLocations.find((s) => s.id === b.storageLocationId)!;
          return { ...b, drug, storageLocation };
        },
        findFirst: async (args: {
          where: { pharmacyId?: string; drugId?: string; batchNumber?: string };
        }) =>
          batches.find(
            (b) =>
              (args.where.pharmacyId === undefined || b.pharmacyId === args.where.pharmacyId) &&
              (args.where.drugId === undefined || b.drugId === args.where.drugId) &&
              (args.where.batchNumber === undefined || b.batchNumber === args.where.batchNumber),
          ) ?? null,
        findMany: async (args?: { where?: BatchWhereFilter; skip?: number; take?: number }) => {
          const sorted = [...filterBatches(args?.where)].sort(
            (a, b) => a.expiryDate.getTime() - b.expiryDate.getTime(),
          );
          const skip = args?.skip ?? 0;
          const take = args?.take ?? sorted.length;
          return sorted.slice(skip, skip + take).map((b) => ({
            ...b,
            drug: drugs.find((d) => d.id === b.drugId)!,
            storageLocation: storageLocations.find((s) => s.id === b.storageLocationId)!,
          }));
        },
        count: async (args?: { where?: BatchWhereFilter }) => filterBatches(args?.where).length,
        create: async (args: { data: Omit<InMemoryBatch, 'id' | 'createdAt' | 'updatedAt'> }) => {
          const created: InMemoryBatch = {
            id: randomUUID(),
            createdAt: new Date(),
            updatedAt: new Date(),
            ...args.data,
          };
          batches.push(created);
          ctx?.undoStack.push(() => {
            const idx = batches.findIndex((b) => b.id === created.id);
            if (idx >= 0) batches.splice(idx, 1);
          });
          return created;
        },
        update: async (args: { where: { id: string }; data: Partial<InMemoryBatch> }) => {
          const found = batches.find((b) => b.id === args.where.id);
          if (!found) throw new Error('Batch not found');
          const snapshot = { ...found };
          Object.assign(found, args.data, { updatedAt: new Date() });
          ctx?.undoStack.push(() => {
            Object.assign(found, snapshot);
          });
          return found;
        },
        updateMany: async (args: {
          where: {
            id: string | { in: string[] };
            status?: BatchStatus;
            quantityReserved?: number;
          };
          data: Partial<InMemoryBatch>;
        }) => {
          const matches = batches.filter((b) => {
            if (typeof args.where.id === 'string') {
              if (b.id !== args.where.id) return false;
            } else if (!args.where.id.in.includes(b.id)) {
              return false;
            }
            if (args.where.status !== undefined && b.status !== args.where.status) {
              return false;
            }
            if (
              args.where.quantityReserved !== undefined &&
              b.quantityReserved !== args.where.quantityReserved
            ) {
              return false;
            }
            return true;
          });
          for (const found of matches) {
            const snapshot = { ...found };
            Object.assign(found, args.data, { updatedAt: new Date() });
            ctx?.undoStack.push(() => {
              Object.assign(found, snapshot);
            });
          }
          return { count: matches.length };
        },
      },

      stockLedger: {
        create: async (args: {
          data: {
            batchId: string;
            pharmacyId: string;
            movementType: LedgerMovementType;
            quantity: number;
            onHandDelta: number;
            reservedDelta: number;
            balanceOnHandAfter: number;
            balanceReservedAfter: number;
            performedByUserId?: string | null;
            prescriptionId?: string | null;
            reservationId?: string | null;
            excursionEventId?: string | null;
            reason: string;
          };
        }) => {
          const created: InMemoryStockLedger = {
            id: randomUUID(),
            batchId: args.data.batchId,
            pharmacyId: args.data.pharmacyId,
            movementType: args.data.movementType,
            quantity: args.data.quantity,
            onHandDelta: args.data.onHandDelta,
            reservedDelta: args.data.reservedDelta,
            balanceOnHandAfter: args.data.balanceOnHandAfter,
            balanceReservedAfter: args.data.balanceReservedAfter,
            performedByUserId: args.data.performedByUserId ?? null,
            prescriptionId: args.data.prescriptionId ?? null,
            reservationId: args.data.reservationId ?? null,
            excursionEventId: args.data.excursionEventId ?? null,
            reason: args.data.reason,
            createdAt: new Date(),
          };
          stockLedgers.push(created);
          ctx?.undoStack.push(() => {
            const idx = stockLedgers.findIndex((l) => l.id === created.id);
            if (idx >= 0) stockLedgers.splice(idx, 1);
          });
          return created;
        },
        findMany: async (args?: { where?: LedgerWhereFilter; skip?: number; take?: number }) => {
          const sorted = [...filterStockLedgers(args?.where)].sort(
            (a, b) => b.createdAt.getTime() - a.createdAt.getTime(),
          );
          const skip = args?.skip ?? 0;
          const take = args?.take ?? sorted.length;
          return sorted.slice(skip, skip + take).map((entry) => {
            const batch = batches.find((b) => b.id === entry.batchId)!;
            const drug = drugs.find((d) => d.id === batch.drugId)!;
            return {
              ...entry,
              batch: {
                batchNumber: batch.batchNumber,
                drugId: batch.drugId,
                drug: { genericName: drug.genericName },
              },
            };
          });
        },
        count: async (args?: { where?: LedgerWhereFilter }) =>
          filterStockLedgers(args?.where).length,
      },

      reservation: {
        findUnique: async (args: { where: { id: string } }) => {
          const r = reservations.find((row) => row.id === args.where.id);
          if (!r) return null;
          const item = prescriptionItems.find((i) => i.id === r.prescriptionItemId);
          return {
            ...r,
            prescriptionItem: item ? { prescriptionId: item.prescriptionId } : null,
          };
        },
        findMany: async (args?: {
          where?: {
            prescriptionItemId?: string | { in: string[] };
            prescriptionItem?: { prescriptionId?: string };
            batch?: { refrigeratorId?: string };
            status?: ReservationStatus;
          };
        }) => {
          return reservations
            .filter((r) => {
              if (args?.where?.status && r.status !== args.where.status) return false;
              if (args?.where?.prescriptionItemId) {
                if (typeof args.where.prescriptionItemId === 'string') {
                  if (r.prescriptionItemId !== args.where.prescriptionItemId) return false;
                } else if (!args.where.prescriptionItemId.in.includes(r.prescriptionItemId)) {
                  return false;
                }
              }
              if (args?.where?.prescriptionItem?.prescriptionId) {
                const item = prescriptionItems.find((i) => i.id === r.prescriptionItemId);
                if (!item || item.prescriptionId !== args.where.prescriptionItem.prescriptionId) {
                  return false;
                }
              }
              if (args?.where?.batch?.refrigeratorId) {
                const batch = batches.find((b) => b.id === r.batchId);
                if (!batch || batch.refrigeratorId !== args.where.batch.refrigeratorId) {
                  return false;
                }
              }
              return true;
            })
            .sort((a, b) => a.batchId.localeCompare(b.batchId))
            .map((r) => {
              const item = prescriptionItems.find((i) => i.id === r.prescriptionItemId);
              const rx = item ? prescriptions.find((p) => p.id === item.prescriptionId) : null;
              const patient = rx ? patients.find((pt) => pt.id === rx.patientId) : null;
              return {
                ...r,
                prescriptionItem: item
                  ? {
                      id: item.id,
                      drugId: item.drugId,
                      prescriptionId: item.prescriptionId,
                      prescription: rx
                        ? {
                            id: rx.id,
                            prescriptionNumber: rx.prescriptionNumber,
                            pharmacyId: rx.pharmacyId,
                            status: rx.status,
                            expiresAt: rx.expiresAt,
                            patient: patient ? { userId: patient.userId } : { userId: null },
                          }
                        : null,
                    }
                  : null,
              };
            });
        },
        create: async (args: {
          data: {
            prescriptionItemId: string;
            batchId: string;
            quantity: number;
            status: ReservationStatus;
            expiresAt?: Date | null;
          };
        }) => {
          const created: InMemoryReservation = {
            id: randomUUID(),
            prescriptionItemId: args.data.prescriptionItemId,
            batchId: args.data.batchId,
            quantity: args.data.quantity,
            status: args.data.status,
            expiresAt: args.data.expiresAt ?? null,
            releasedReason: null,
            createdAt: new Date(),
            updatedAt: new Date(),
          };
          reservations.push(created);
          ctx?.undoStack.push(() => {
            const idx = reservations.findIndex((r) => r.id === created.id);
            if (idx >= 0) reservations.splice(idx, 1);
          });
          return created;
        },
        updateMany: async (args: {
          where: {
            id?: string;
            prescriptionItemId?: { in: string[] };
            status?: ReservationStatus;
          };
          data: Partial<InMemoryReservation>;
        }) => {
          const matches = reservations.filter((r) => {
            if (args.where.id && r.id !== args.where.id) return false;
            if (args.where.status && r.status !== args.where.status) return false;
            if (
              args.where.prescriptionItemId &&
              !args.where.prescriptionItemId.in.includes(r.prescriptionItemId)
            ) {
              return false;
            }
            return true;
          });
          for (const found of matches) {
            const snapshot = { ...found };
            Object.assign(found, args.data, { updatedAt: new Date() });
            ctx?.undoStack.push(() => {
              Object.assign(found, snapshot);
            });
          }
          return { count: matches.length };
        },
      },

      prescription: {
        findUnique: async (args: { where: { id: string } }) => {
          const found = prescriptions.find((p) => p.id === args.where.id);
          return found ? enrichPrescription(found) : null;
        },
        findMany: async (args?: {
          where?: PrescriptionWhereFilter;
          skip?: number;
          take?: number;
        }) => {
          const sorted = [...filterPrescriptions(args?.where)].sort(
            (a, b) => (b.submittedAt?.getTime() ?? 0) - (a.submittedAt?.getTime() ?? 0),
          );
          const skip = args?.skip ?? 0;
          const take = args?.take ?? sorted.length;
          return sorted.slice(skip, skip + take).map((p) => enrichPrescription(p));
        },
        count: async (args?: { where?: PrescriptionWhereFilter }) =>
          filterPrescriptions(args?.where).length,
        create: async (args: {
          data: {
            prescriptionNumber: string;
            pharmacyId: string;
            patientId: string;
            doctorId: string;
            status: PrescriptionStatus;
            isCompounded: boolean;
            clinicalNotes?: string | null;
            submittedAt: Date;
            expiresAt: Date;
          };
        }) => {
          const created: InMemoryPrescription = {
            id: randomUUID(),
            prescriptionNumber: args.data.prescriptionNumber,
            pharmacyId: args.data.pharmacyId,
            patientId: args.data.patientId,
            doctorId: args.data.doctorId,
            status: args.data.status,
            isCompounded: args.data.isCompounded,
            clinicalNotes: args.data.clinicalNotes ?? null,
            rejectionReason: null,
            safetyOverrideReason: null,
            verifiedById: null,
            controlledApprovedById: null,
            dispensedById: null,
            submittedAt: args.data.submittedAt,
            verifiedAt: null,
            preparingAt: null,
            readyAt: null,
            dispensedAt: null,
            expiresAt: args.data.expiresAt,
            createdAt: new Date(),
            updatedAt: new Date(),
          };
          prescriptions.push(created);
          ctx?.undoStack.push(() => {
            const idx = prescriptions.findIndex((p) => p.id === created.id);
            if (idx >= 0) prescriptions.splice(idx, 1);
          });
          return created;
        },
        update: async (args: { where: { id: string }; data: Partial<InMemoryPrescription> }) => {
          const found = prescriptions.find((p) => p.id === args.where.id);
          if (!found) throw new Error('Prescription not found');
          const snapshot = { ...found };
          Object.assign(found, args.data, { updatedAt: new Date() });
          ctx?.undoStack.push(() => {
            Object.assign(found, snapshot);
          });
          return found;
        },
        updateMany: async (args: {
          where: { id: string; status?: PrescriptionStatus };
          data: Partial<InMemoryPrescription>;
        }) => {
          const found = prescriptions.find(
            (p) =>
              p.id === args.where.id &&
              (args.where.status === undefined || p.status === args.where.status),
          );
          if (!found) return { count: 0 };
          const snapshot = { ...found };
          Object.assign(found, args.data, { updatedAt: new Date() });
          ctx?.undoStack.push(() => {
            Object.assign(found, snapshot);
          });
          return { count: 1 };
        },
      },

      prescriptionItem: {
        create: async (args: {
          data: {
            prescriptionId: string;
            drugId: string;
            dose: string;
            frequency: string;
            quantity: number;
            instructions: string;
          };
        }) => {
          const created: InMemoryPrescriptionItem = {
            id: randomUUID(),
            ...args.data,
            createdAt: new Date(),
          };
          prescriptionItems.push(created);
          ctx?.undoStack.push(() => {
            const idx = prescriptionItems.findIndex((i) => i.id === created.id);
            if (idx >= 0) prescriptionItems.splice(idx, 1);
          });
          return created;
        },
      },

      prescriptionStatusHistory: {
        create: async (args: {
          data: {
            prescriptionId: string;
            fromStatus: PrescriptionStatus | null;
            toStatus: PrescriptionStatus;
            changedByUserId: string | null;
            reason: string | null;
          };
        }) => {
          const created = {
            id: randomUUID(),
            ...args.data,
            changedAt: new Date(),
          };
          prescriptionStatusHistory.push(created);
          ctx?.undoStack.push(() => {
            const idx = prescriptionStatusHistory.findIndex((h) => h.id === created.id);
            if (idx >= 0) prescriptionStatusHistory.splice(idx, 1);
          });
          return created;
        },
      },

      pickupCounter: {
        findMany: async (args?: { where?: { pharmacyId?: string; isActive?: boolean } }) =>
          pickupCounters.filter(
            (c) =>
              (!args?.where?.pharmacyId || c.pharmacyId === args.where.pharmacyId) &&
              (args?.where?.isActive === undefined || c.isActive === args.where.isActive),
          ),
        findUnique: async (args: { where: { id?: string; code?: string } }) => {
          if (args.where.id) return pickupCounters.find((c) => c.id === args.where.id) ?? null;
          if (args.where.code)
            return pickupCounters.find((c) => c.code === args.where.code) ?? null;
          return null;
        },
        create: async (args: { data: { pharmacyId: string; code: string; name: string } }) => {
          const created: InMemoryPickupCounter = {
            id: randomUUID(),
            ...args.data,
            isActive: true,
            createdAt: new Date(),
            updatedAt: new Date(),
          };
          pickupCounters.push(created);
          return created;
        },
        update: async (args: { where: { id: string }; data: Partial<InMemoryPickupCounter> }) => {
          const found = pickupCounters.find((c) => c.id === args.where.id);
          if (!found) throw new Error('Counter not found');
          Object.assign(found, args.data, { updatedAt: new Date() });
          return found;
        },
      },

      pickupSlot: {
        findUnique: async (args: { where: { id: string } }) => {
          const slot = pickupSlots.find((s) => s.id === args.where.id);
          if (!slot) return null;
          const counter = pickupCounters.find((c) => c.id === slot.counterId)!;
          return { ...slot, counter };
        },
        findFirst: async (args: { where: { counterId?: string; startTime?: Date } }) =>
          pickupSlots.find(
            (s) =>
              (!args.where.counterId || s.counterId === args.where.counterId) &&
              (!args.where.startTime || s.startTime.getTime() === args.where.startTime.getTime()),
          ) ?? null,
        findMany: async (args?: {
          where?: {
            isActive?: boolean;
            counterId?: string;
            slotDate?: Date;
            counter?: { isActive?: boolean; pharmacyId?: string };
          };
        }) => {
          return pickupSlots
            .filter((s) => {
              const counter = pickupCounters.find((c) => c.id === s.counterId)!;
              if (args?.where?.isActive !== undefined && s.isActive !== args.where.isActive) {
                return false;
              }
              if (args?.where?.counterId && s.counterId !== args.where.counterId) return false;
              if (
                args?.where?.slotDate &&
                toDateOnly(s.slotDate).getTime() !== toDateOnly(args.where.slotDate).getTime()
              ) {
                return false;
              }
              if (
                args?.where?.counter?.isActive !== undefined &&
                counter.isActive !== args.where.counter.isActive
              ) {
                return false;
              }
              if (
                args?.where?.counter?.pharmacyId &&
                counter.pharmacyId !== args.where.counter.pharmacyId
              ) {
                return false;
              }
              return true;
            })
            .sort((a, b) => a.startTime.getTime() - b.startTime.getTime())
            .map((s) => ({
              ...s,
              counter: pickupCounters.find((c) => c.id === s.counterId)!,
            }));
        },
        create: async (args: {
          data: {
            counterId: string;
            slotDate: Date;
            startTime: Date;
            endTime: Date;
            capacity: number;
            booked: number;
          };
        }) => {
          const created: InMemoryPickupSlot = {
            id: randomUUID(),
            ...args.data,
            isActive: true,
            createdAt: new Date(),
            updatedAt: new Date(),
          };
          pickupSlots.push(created);
          return {
            ...created,
            counter: pickupCounters.find((c) => c.id === created.counterId)!,
          };
        },
        update: async (args: { where: { id: string }; data: Partial<InMemoryPickupSlot> }) => {
          const found = pickupSlots.find((s) => s.id === args.where.id);
          if (!found) throw new Error('Slot not found');
          Object.assign(found, args.data, { updatedAt: new Date() });
          return {
            ...found,
            counter: pickupCounters.find((c) => c.id === found.counterId)!,
          };
        },
      },

      pickupBooking: {
        findUnique: async (args: { where: { id: string } }) => {
          const found = pickupBookings.find((b) => b.id === args.where.id);
          return found ? enrichBooking(found) : null;
        },
        findFirst: async (args: { where?: PickupBookingWhereFilter }) => {
          const found = filterBookings(args?.where)[0];
          return found ? enrichBooking(found) : null;
        },
        findMany: async (args?: {
          where?: PickupBookingWhereFilter;
          skip?: number;
          take?: number;
        }) => {
          const sorted = [...filterBookings(args?.where)].sort(
            (a, b) => b.createdAt.getTime() - a.createdAt.getTime(),
          );
          const skip = args?.skip ?? 0;
          const take = args?.take ?? sorted.length;
          return sorted.slice(skip, skip + take).map((b) => enrichBooking(b));
        },
        count: async (args?: { where?: PickupBookingWhereFilter }) =>
          filterBookings(args?.where).length,
        create: async (args: {
          data: {
            prescriptionId: string;
            slotId: string;
            patientId: string;
            bookingCode: string;
            status: PickupBookingStatus;
          };
        }) => {
          // Enforce partial unique index: at most one CONFIRMED or CHECKED_IN booking per prescription
          const duplicateActive = pickupBookings.some(
            (b) =>
              b.prescriptionId === args.data.prescriptionId &&
              (b.status === 'CONFIRMED' || b.status === 'CHECKED_IN'),
          );
          if (duplicateActive) {
            throw new Error(
              'Unique constraint failed on pickup_bookings_one_active_per_prescription_idx',
            );
          }

          const created: InMemoryPickupBooking = {
            id: randomUUID(),
            ...args.data,
            isAtRisk: false,
            atRiskReason: null,
            checkedInAt: null,
            completedAt: null,
            cancelledAt: null,
            cancelReason: null,
            createdAt: new Date(),
            updatedAt: new Date(),
          };
          pickupBookings.push(created);
          ctx?.undoStack.push(() => {
            const idx = pickupBookings.findIndex((b) => b.id === created.id);
            if (idx >= 0) pickupBookings.splice(idx, 1);
          });
          return created;
        },
        update: async (args: { where: { id: string }; data: Partial<InMemoryPickupBooking> }) => {
          const found = pickupBookings.find((b) => b.id === args.where.id);
          if (!found) throw new Error('Booking not found');
          const snapshot = { ...found };
          Object.assign(found, args.data, { updatedAt: new Date() });
          ctx?.undoStack.push(() => {
            Object.assign(found, snapshot);
          });
          return found;
        },
        updateMany: async (args: {
          where: {
            id?: string | { in: string[] };
            prescriptionId?: string | { in: string[] };
            status?: PickupBookingStatus | { in: PickupBookingStatus[] };
            isAtRisk?: boolean;
          };
          data: Partial<InMemoryPickupBooking>;
        }) => {
          const matches = pickupBookings.filter((b) => {
            if (args.where.id) {
              if (typeof args.where.id === 'string') {
                if (b.id !== args.where.id) return false;
              } else if (!args.where.id.in.includes(b.id)) {
                return false;
              }
            }
            if (args.where.prescriptionId) {
              if (typeof args.where.prescriptionId === 'string') {
                if (b.prescriptionId !== args.where.prescriptionId) return false;
              } else if (!args.where.prescriptionId.in.includes(b.prescriptionId)) {
                return false;
              }
            }
            if (args.where.isAtRisk !== undefined && b.isAtRisk !== args.where.isAtRisk) {
              return false;
            }
            if (args.where.status) {
              if (typeof args.where.status === 'string') {
                if (b.status !== args.where.status) return false;
              } else if (!args.where.status.in.includes(b.status)) {
                return false;
              }
            }
            return true;
          });
          for (const found of matches) {
            const snapshot = { ...found };
            Object.assign(found, args.data, { updatedAt: new Date() });
            ctx?.undoStack.push(() => {
              Object.assign(found, snapshot);
            });
          }
          return { count: matches.length };
        },
      },

      notification: {
        findUnique: async (args: { where: { id: string } }) =>
          notifications.find((n) => n.id === args.where.id) ?? null,
        findFirst: async (args: {
          where: {
            userId?: string;
            pharmacyId?: string;
            type?: NotificationType;
            relatedEntityId?: string;
            isRead?: boolean;
          };
        }) =>
          notifications.find(
            (n) =>
              (args.where.userId === undefined || n.userId === args.where.userId) &&
              (args.where.pharmacyId === undefined || n.pharmacyId === args.where.pharmacyId) &&
              (args.where.type === undefined || n.type === args.where.type) &&
              (args.where.relatedEntityId === undefined ||
                n.relatedEntityId === args.where.relatedEntityId) &&
              (args.where.isRead === undefined || n.isRead === args.where.isRead),
          ) ?? null,
        findMany: async (args?: {
          where?: {
            userId?: string;
            pharmacyId?: string;
            isRead?: boolean;
            type?: NotificationType;
          };
          skip?: number;
          take?: number;
        }) => {
          const filtered = notifications
            .filter(
              (n) =>
                (args?.where?.userId === undefined || n.userId === args.where.userId) &&
                (args?.where?.pharmacyId === undefined || n.pharmacyId === args.where.pharmacyId) &&
                (args?.where?.isRead === undefined || n.isRead === args.where.isRead) &&
                (args?.where?.type === undefined || n.type === args.where.type),
            )
            .sort((a, b) => {
              const tDiff = b.createdAt.getTime() - a.createdAt.getTime();
              return tDiff !== 0 ? tDiff : b.id.localeCompare(a.id);
            });
          const skip = args?.skip ?? 0;
          const take = args?.take ?? filtered.length;
          return filtered.slice(skip, skip + take);
        },
        count: async (args?: {
          where?: {
            userId?: string;
            pharmacyId?: string;
            isRead?: boolean;
            type?: NotificationType;
          };
        }) =>
          notifications.filter(
            (n) =>
              (args?.where?.userId === undefined || n.userId === args.where.userId) &&
              (args?.where?.pharmacyId === undefined || n.pharmacyId === args.where.pharmacyId) &&
              (args?.where?.isRead === undefined || n.isRead === args.where.isRead) &&
              (args?.where?.type === undefined || n.type === args.where.type),
          ).length,
        create: async (args: {
          data: {
            userId?: string | null;
            pharmacyId?: string | null;
            targetRole?: UserRole | null;
            type: NotificationType;
            title: string;
            message: string;
            relatedEntityType?: string | null;
            relatedEntityId?: string | null;
          };
        }) => {
          const created: InMemoryNotification = {
            id: randomUUID(),
            userId: args.data.userId ?? null,
            pharmacyId: args.data.pharmacyId ?? null,
            targetRole: args.data.targetRole ?? null,
            type: args.data.type,
            title: args.data.title,
            message: args.data.message,
            relatedEntityType: args.data.relatedEntityType ?? null,
            relatedEntityId: args.data.relatedEntityId ?? null,
            isRead: false,
            readAt: null,
            createdAt: new Date(),
          };
          notifications.push(created);
          ctx?.undoStack.push(() => {
            const idx = notifications.findIndex((n) => n.id === created.id);
            if (idx >= 0) notifications.splice(idx, 1);
          });
          return created;
        },
        createMany: async (args: {
          data: Array<{
            userId?: string | null;
            pharmacyId?: string | null;
            targetRole?: UserRole | null;
            type: NotificationType;
            title: string;
            message: string;
            relatedEntityType?: string | null;
            relatedEntityId?: string | null;
          }>;
        }) => {
          for (const item of args.data) {
            const created: InMemoryNotification = {
              id: randomUUID(),
              userId: item.userId ?? null,
              pharmacyId: item.pharmacyId ?? null,
              targetRole: item.targetRole ?? null,
              type: item.type,
              title: item.title,
              message: item.message,
              relatedEntityType: item.relatedEntityType ?? null,
              relatedEntityId: item.relatedEntityId ?? null,
              isRead: false,
              readAt: null,
              createdAt: new Date(),
            };
            notifications.push(created);
            ctx?.undoStack.push(() => {
              const idx = notifications.findIndex((n) => n.id === created.id);
              if (idx >= 0) notifications.splice(idx, 1);
            });
          }
          return { count: args.data.length };
        },
        update: async (args: { where: { id: string }; data: Partial<InMemoryNotification> }) => {
          const found = notifications.find((n) => n.id === args.where.id);
          if (!found) throw new Error('Notification not found');
          const snapshot = { ...found };
          Object.assign(found, args.data);
          ctx?.undoStack.push(() => {
            Object.assign(found, snapshot);
          });
          return found;
        },
        updateMany: async (args: {
          where: { userId?: string; isRead?: boolean };
          data: Partial<InMemoryNotification>;
        }) => {
          const matches = notifications.filter(
            (n) =>
              (args.where.userId === undefined || n.userId === args.where.userId) &&
              (args.where.isRead === undefined || n.isRead === args.where.isRead),
          );
          for (const found of matches) {
            const snapshot = { ...found };
            Object.assign(found, args.data);
            ctx?.undoStack.push(() => {
              Object.assign(found, snapshot);
            });
          }
          return { count: matches.length };
        },
      },
    };

    return models;
  }

  const rootModels = buildScopedClient(null);
  const prisma = {
    ...rootModels,
    $transaction: async <T>(
      fn: (tx: ReturnType<typeof buildScopedClient>) => Promise<T>,
    ): Promise<T> => {
      const ctx: TxContext = {
        heldLocks: new Map(),
        undoStack: [],
      };
      const txClient = buildScopedClient(ctx);
      try {
        return await fn(txClient);
      } catch (error) {
        for (let i = ctx.undoStack.length - 1; i >= 0; i -= 1) {
          ctx.undoStack[i]();
        }
        throw error;
      } finally {
        releaseAllLocks(ctx);
      }
    },
  };

  return {
    prisma,
    seed,
    state: {
      pharmacies,
      users,
      patients,
      patientAllergies,
      drugs,
      drugInteractions,
      storageLocations,
      refrigerators,
      batches,
      stockLedgers,
      reservations,
      prescriptions,
      prescriptionItems,
      prescriptionStatusHistory,
      pickupCounters,
      pickupSlots,
      pickupBookings,
      notifications,
    },
  };
}
