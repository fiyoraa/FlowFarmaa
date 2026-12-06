import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import {
  LedgerMovementType,
  PickupBookingStatus,
  PrescriptionStatus,
  Prisma,
} from '@prisma/client';
import type { Model } from 'mongoose';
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
import type {
  AdminDashboardAnalyticsDto,
  AnalyticsDashboardQueryDto,
  ColdChainTimelinePointDto,
  DailyWaitingTimePointDto,
} from './dto/analytics.dto';

interface DailyWaitingSqlRow {
  date: string;
  isCompounded: boolean;
  dispensedCount: number;
  avgMinutes: number | null;
  p90Minutes: number | null;
}

interface OverallWaitingSqlRow {
  overallAvgMinutes: number | null;
  overallP90Minutes: number | null;
}

interface StatusCountSqlRow {
  status: PrescriptionStatus;
  count: number;
}

interface TopDispensedSqlRow {
  drugId: string;
  sku: string;
  genericName: string;
  totalUnitsDispensed: number;
  dispenseMovementCount: number;
}

interface ControlledMovementSqlRow {
  movementType: LedgerMovementType;
  totalQuantity: number;
  entryCount: number;
}

interface SlotUtilSqlRow {
  totalCapacity: number;
  totalBooked: number;
}

interface BookingStatusSqlRow {
  status: PickupBookingStatus;
  count: number;
}

@Injectable()
export class AnalyticsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly accessPolicy: AccessPolicyService,
    @InjectModel(TemperatureLog.name)
    private readonly temperatureLogModel: Model<TemperatureLogDocument>,
    @InjectModel(ExcursionEvent.name)
    private readonly excursionEventModel: Model<ExcursionEventDocument>,
  ) {}

  async getAdminDashboard(
    actor: AuthenticatedUser,
    query: AnalyticsDashboardQueryDto,
  ): Promise<AdminDashboardAnalyticsDto> {
    if (!actor.pharmacyId) {
      throw new BadRequestException({
        code: 'PHARMACY_CONTEXT_REQUIRED',
        message: 'Staff user is not assigned to a pharmacy depot',
      });
    }

    const pharmacyId = actor.pharmacyId;
    await this.accessPolicy.assertPharmacyScope(actor, pharmacyId, {
      entityType: 'Analytics',
      entityId: pharmacyId,
    });

    const pharmacy = await this.prisma.pharmacy.findUnique({
      where: { id: pharmacyId },
    });
    if (!pharmacy) {
      throw new NotFoundException({
        code: 'PHARMACY_NOT_FOUND',
        message: 'Pharmacy depot not found',
      });
    }

    const days = query.days ?? 14;
    const now = new Date();
    const since = new Date(now.getTime() - days * 86_400_000);
    const nearExpiryCutoff = new Date(now.getTime() + 60 * 86_400_000);
    const todayUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));

    const [
      dailyWaitingRows,
      overallWaitingRows,
      statusRows,
      topDispensedRows,
      controlledRows,
      slotUtilRows,
      bookingStatusRows,
      drugs,
      batches,
      controlledDispensedCount,
      refrigerators,
    ] = await Promise.all([
      this.prisma.$queryRaw<DailyWaitingSqlRow[]>(Prisma.sql`
        SELECT
          TO_CHAR(DATE_TRUNC('day', dispensed_at AT TIME ZONE 'UTC'), 'YYYY-MM-DD') AS "date",
          is_compounded AS "isCompounded",
          COUNT(*)::int AS "dispensedCount",
          ROUND(AVG(EXTRACT(EPOCH FROM (dispensed_at - submitted_at)) / 60.0)::numeric, 2)::float8 AS "avgMinutes",
          ROUND((PERCENTILE_CONT(0.9) WITHIN GROUP (ORDER BY EXTRACT(EPOCH FROM (dispensed_at - submitted_at)) / 60.0))::numeric, 2)::float8 AS "p90Minutes"
        FROM prescriptions
        WHERE pharmacy_id = ${pharmacyId}::uuid
          AND status = 'DISPENSED'::"PrescriptionStatus"
          AND dispensed_at IS NOT NULL
          AND dispensed_at >= ${since}
        GROUP BY 1, 2
        ORDER BY 1 ASC
      `),
      this.prisma.$queryRaw<OverallWaitingSqlRow[]>(Prisma.sql`
        SELECT
          ROUND(AVG(EXTRACT(EPOCH FROM (dispensed_at - submitted_at)) / 60.0)::numeric, 2)::float8 AS "overallAvgMinutes",
          ROUND((PERCENTILE_CONT(0.9) WITHIN GROUP (ORDER BY EXTRACT(EPOCH FROM (dispensed_at - submitted_at)) / 60.0))::numeric, 2)::float8 AS "overallP90Minutes"
        FROM prescriptions
        WHERE pharmacy_id = ${pharmacyId}::uuid
          AND status = 'DISPENSED'::"PrescriptionStatus"
          AND dispensed_at IS NOT NULL
          AND dispensed_at >= ${since}
      `),
      this.prisma.$queryRaw<StatusCountSqlRow[]>(Prisma.sql`
        SELECT
          status AS "status",
          COUNT(*)::int AS "count"
        FROM prescriptions
        WHERE pharmacy_id = ${pharmacyId}::uuid
        GROUP BY status
      `),
      this.prisma.$queryRaw<TopDispensedSqlRow[]>(Prisma.sql`
        SELECT
          d.id AS "drugId",
          d.sku AS "sku",
          d.generic_name AS "genericName",
          SUM(sl.quantity)::int AS "totalUnitsDispensed",
          COUNT(*)::int AS "dispenseMovementCount"
        FROM stock_ledger sl
        JOIN batches b ON b.id = sl.batch_id
        JOIN drugs d ON d.id = b.drug_id
        WHERE sl.pharmacy_id = ${pharmacyId}::uuid
          AND sl.movement_type = 'DISPENSE'::"LedgerMovementType"
          AND sl.created_at >= ${since}
        GROUP BY d.id, d.sku, d.generic_name
        ORDER BY SUM(sl.quantity) DESC, d.generic_name ASC
        LIMIT 10
      `),
      this.prisma.$queryRaw<ControlledMovementSqlRow[]>(Prisma.sql`
        SELECT
          sl.movement_type AS "movementType",
          SUM(sl.quantity)::int AS "totalQuantity",
          COUNT(*)::int AS "entryCount"
        FROM stock_ledger sl
        JOIN batches b ON b.id = sl.batch_id
        JOIN drugs d ON d.id = b.drug_id
        WHERE sl.pharmacy_id = ${pharmacyId}::uuid
          AND d.is_controlled = true
          AND sl.created_at >= ${since}
        GROUP BY sl.movement_type
        ORDER BY sl.movement_type ASC
      `),
      this.prisma.$queryRaw<SlotUtilSqlRow[]>(Prisma.sql`
        SELECT
          COALESCE(SUM(ps.capacity), 0)::int AS "totalCapacity",
          COALESCE(SUM(ps.booked), 0)::int AS "totalBooked"
        FROM pickup_slots ps
        JOIN pickup_counters pc ON pc.id = ps.counter_id
        WHERE pc.pharmacy_id = ${pharmacyId}::uuid
          AND ps.slot_date >= ${since}::date
      `),
      this.prisma.$queryRaw<BookingStatusSqlRow[]>(Prisma.sql`
        SELECT
          pb.status AS "status",
          COUNT(*)::int AS "count"
        FROM pickup_bookings pb
        JOIN pickup_slots ps ON ps.id = pb.slot_id
        JOIN pickup_counters pc ON pc.id = ps.counter_id
        WHERE pc.pharmacy_id = ${pharmacyId}::uuid
          AND pb.created_at >= ${since}
        GROUP BY pb.status
      `),
      this.prisma.drug.findMany({
        where: { isActive: true },
        take: 500,
      }),
      this.prisma.batch.findMany({
        where: { pharmacyId },
        take: 1000,
      }),
      this.prisma.prescription.count({
        where: {
          pharmacyId,
          status: 'DISPENSED',
          controlledApprovedById: { not: null },
          dispensedAt: { gte: since },
        },
      }),
      this.prisma.refrigerator.findMany({
        where: { pharmacyId },
        orderBy: [{ code: 'asc' }],
      }),
    ]);

    // Shape daily waiting time pivot
    const dailyMap = new Map<string, DailyWaitingTimePointDto>();
    for (const row of dailyWaitingRows) {
      const point = dailyMap.get(row.date) ?? {
        date: row.date,
        nonCompoundedAvg: null,
        nonCompoundedP90: null,
        compoundedAvg: null,
        compoundedP90: null,
        dispensedCount: 0,
      };
      point.dispensedCount += Number(row.dispensedCount);
      if (row.isCompounded) {
        point.compoundedAvg = row.avgMinutes !== null ? Number(row.avgMinutes) : null;
        point.compoundedP90 = row.p90Minutes !== null ? Number(row.p90Minutes) : null;
      } else {
        point.nonCompoundedAvg = row.avgMinutes !== null ? Number(row.avgMinutes) : null;
        point.nonCompoundedP90 = row.p90Minutes !== null ? Number(row.p90Minutes) : null;
      }
      dailyMap.set(row.date, point);
    }

    const overallRow = overallWaitingRows[0];

    // Stock-out and low-stock alert calculation across active formulary drugs
    const availableByDrug = new Map<string, number>();
    for (const batch of batches) {
      if (
        batch.status === 'AVAILABLE' &&
        new Date(batch.expiryDate).getTime() >= todayUtc.getTime()
      ) {
        const avail = Math.max(0, batch.quantityOnHand - batch.quantityReserved);
        availableByDrug.set(batch.drugId, (availableByDrug.get(batch.drugId) ?? 0) + avail);
      }
    }

    const stockAlerts = drugs
      .map((drug) => {
        const availableQuantity = availableByDrug.get(drug.id) ?? 0;
        const isOut = availableQuantity === 0;
        const isLow = availableQuantity < drug.reorderLevel;
        if (!isOut && !isLow) return null;
        return {
          drugId: drug.id,
          sku: drug.sku,
          genericName: drug.genericName,
          reorderLevel: drug.reorderLevel,
          availableQuantity,
          severity: isOut ? ('STOCK_OUT' as const) : ('LOW_STOCK' as const),
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null)
      .sort((a, b) => a.availableQuantity - b.availableQuantity);

    // Near-expiry batches (<= 60 days) with estimated financial value at risk
    const drugById = new Map(drugs.map((d) => [d.id, d]));
    const nearExpiryBatches = batches
      .filter((batch) => {
        const expMs = new Date(batch.expiryDate).getTime();
        return (
          (batch.status === 'AVAILABLE' || batch.status === 'QUARANTINED') &&
          batch.quantityOnHand > 0 &&
          expMs <= nearExpiryCutoff.getTime()
        );
      })
      .map((batch) => {
        const drug = drugById.get(batch.drugId);
        const unitPrice = drug ? Number(drug.unitPrice) : 0;
        const estimatedValueAtRisk = Number((batch.quantityOnHand * unitPrice).toFixed(2));
        const daysUntilExpiry = Math.ceil(
          (new Date(batch.expiryDate).getTime() - todayUtc.getTime()) / 86_400_000,
        );
        return {
          batchId: batch.id,
          batchNumber: batch.batchNumber,
          drugId: batch.drugId,
          drugName: drug?.genericName ?? 'Unknown Drug',
          expiryDate: new Date(batch.expiryDate).toISOString().slice(0, 10),
          daysUntilExpiry,
          quantityOnHand: batch.quantityOnHand,
          unitPrice,
          estimatedValueAtRisk,
          status: batch.status,
        };
      })
      .sort((a, b) => a.daysUntilExpiry - b.daysUntilExpiry);

    const totalEstimatedValueAtRisk = Number(
      nearExpiryBatches.reduce((sum, item) => sum + item.estimatedValueAtRisk, 0).toFixed(2),
    );

    // Pickup metrics
    const totalCapacity = Number(slotUtilRows[0]?.totalCapacity ?? 0);
    const totalBooked = Number(slotUtilRows[0]?.totalBooked ?? 0);
    const utilizationPercent =
      totalCapacity > 0 ? Number(((totalBooked / totalCapacity) * 100).toFixed(1)) : 0;

    const bookingCountByStatus = new Map(
      bookingStatusRows.map((row) => [row.status, Number(row.count)]),
    );
    const completedCount = bookingCountByStatus.get('COMPLETED') ?? 0;
    const noShowCount = bookingCountByStatus.get('NO_SHOW') ?? 0;
    const cancelledCount = bookingCountByStatus.get('CANCELLED') ?? 0;
    const activeCount =
      (bookingCountByStatus.get('CONFIRMED') ?? 0) + (bookingCountByStatus.get('CHECKED_IN') ?? 0);
    const finalizedAttendanceDenominator = completedCount + noShowCount;
    const noShowRatePercent =
      finalizedAttendanceDenominator > 0
        ? Number(((noShowCount / finalizedAttendanceDenominator) * 100).toFixed(1))
        : 0;

    // MongoDB Aggregation Pipeline for selected refrigerator temperature timeline
    let selectedFridge = refrigerators[0] ?? null;
    if (query.refrigeratorId) {
      const requested = refrigerators.find((r) => r.id === query.refrigeratorId);
      if (!requested) {
        throw new NotFoundException({
          code: ErrorCodes.REFRIGERATOR_NOT_FOUND,
          message: 'Refrigerator not found in your pharmacy depot',
        });
      }
      selectedFridge = requested;
    }

    let timelinePoints: ColdChainTimelinePointDto[] = [];
    let timelineExcursions: AdminDashboardAnalyticsDto['coldChainTimeline']['excursions'] = [];

    if (selectedFridge) {
      const [aggregatedPoints, excursionDocs] = await Promise.all([
        this.temperatureLogModel.aggregate<ColdChainTimelinePointDto>([
          {
            $match: {
              refrigeratorId: selectedFridge.id,
              recordedAt: { $gte: since },
            },
          },
          { $sort: { recordedAt: 1 } },
          {
            $group: {
              _id: {
                $dateToString: {
                  format: '%Y-%m-%dT%H:00:00.000Z',
                  date: '$recordedAt',
                  timezone: 'UTC',
                },
              },
              avgCelsius: { $avg: '$temperatureCelsius' },
              minCelsius: { $min: '$temperatureCelsius' },
              maxCelsius: { $max: '$temperatureCelsius' },
              readingCount: { $sum: 1 },
              outOfRangeCount: {
                $sum: { $cond: ['$isOutOfRange', 1, 0] },
              },
            },
          },
          {
            $project: {
              _id: 0,
              bucketTime: '$_id',
              avgCelsius: { $round: ['$avgCelsius', 2] },
              minCelsius: { $round: ['$minCelsius', 2] },
              maxCelsius: { $round: ['$maxCelsius', 2] },
              readingCount: 1,
              hasOutOfRange: { $gt: ['$outOfRangeCount', 0] },
            },
          },
          { $sort: { bucketTime: 1 } },
        ]),
        this.excursionEventModel
          .find({
            refrigeratorId: selectedFridge.id,
            detectedAt: { $gte: since },
          })
          .sort({ startedAt: 1 })
          .lean(),
      ]);

      timelinePoints = aggregatedPoints;
      timelineExcursions = excursionDocs.map((exc) => ({
        id: exc._id.toString(),
        status: exc.status,
        startedAt: new Date(exc.startedAt).toISOString(),
        resolvedAt: exc.resolvedAt ? new Date(exc.resolvedAt).toISOString() : null,
        peakTemperatureCelsius: exc.peakTemperatureCelsius,
        minTemperatureCelsius: exc.minTemperatureCelsius,
      }));
    }

    return {
      pharmacyId: pharmacy.id,
      pharmacyName: pharmacy.name,
      days,
      waitingTime: {
        nonCompoundedTargetMinutes: pharmacy.nonCompoundedTargetMinutes,
        compoundedTargetMinutes: pharmacy.compoundedTargetMinutes,
        overallAvgMinutes:
          overallRow?.overallAvgMinutes !== null && overallRow?.overallAvgMinutes !== undefined
            ? Number(overallRow.overallAvgMinutes)
            : null,
        overallP90Minutes:
          overallRow?.overallP90Minutes !== null && overallRow?.overallP90Minutes !== undefined
            ? Number(overallRow.overallP90Minutes)
            : null,
        daily: Array.from(dailyMap.values()),
      },
      prescriptionsByStatus: statusRows.map((row) => ({
        status: row.status,
        count: Number(row.count),
      })),
      topDispensedDrugs: topDispensedRows.map((row) => ({
        drugId: row.drugId,
        sku: row.sku,
        genericName: row.genericName,
        totalUnitsDispensed: Number(row.totalUnitsDispensed),
        dispenseMovementCount: Number(row.dispenseMovementCount),
      })),
      stockAlerts,
      nearExpiry: {
        totalEstimatedValueAtRisk,
        batches: nearExpiryBatches,
      },
      pickupMetrics: {
        totalCapacity,
        totalBooked,
        utilizationPercent,
        completedCount,
        noShowCount,
        cancelledCount,
        activeCount,
        noShowRatePercent,
      },
      controlledDrugSummary: {
        totalControlledPrescriptionsDispensed: controlledDispensedCount,
        movementsByType: controlledRows.map((row) => ({
          movementType: row.movementType,
          totalQuantity: Number(row.totalQuantity),
          entryCount: Number(row.entryCount),
        })),
      },
      coldChainTimeline: {
        refrigeratorId: selectedFridge?.id ?? null,
        refrigeratorCode: selectedFridge?.code ?? null,
        refrigeratorName: selectedFridge?.name ?? null,
        minSafeCelsius: selectedFridge ? Number(selectedFridge.minTempCelsius) : 2.0,
        maxSafeCelsius: selectedFridge ? Number(selectedFridge.maxTempCelsius) : 8.0,
        points: timelinePoints,
        excursions: timelineExcursions,
      },
    };
  }
}
