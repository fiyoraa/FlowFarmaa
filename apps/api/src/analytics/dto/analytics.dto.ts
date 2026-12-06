import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { BatchStatus, LedgerMovementType, PrescriptionStatus } from '@prisma/client';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsUUID, Max, Min } from 'class-validator';

export class AnalyticsDashboardQueryDto {
  @ApiPropertyOptional({ default: 14, minimum: 1, maximum: 90 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(90)
  days: number = 14;

  @ApiPropertyOptional({ description: 'Specific refrigerator UUID for the cold-chain timeline' })
  @IsOptional()
  @IsUUID()
  refrigeratorId?: string;
}

export class DailyWaitingTimePointDto {
  @ApiProperty({ example: '2026-12-07' })
  date!: string;

  @ApiPropertyOptional({ nullable: true })
  nonCompoundedAvg!: number | null;

  @ApiPropertyOptional({ nullable: true })
  nonCompoundedP90!: number | null;

  @ApiPropertyOptional({ nullable: true })
  compoundedAvg!: number | null;

  @ApiPropertyOptional({ nullable: true })
  compoundedP90!: number | null;

  @ApiProperty()
  dispensedCount!: number;
}

export class WaitingTimeMetricsDto {
  @ApiProperty()
  nonCompoundedTargetMinutes!: number;

  @ApiProperty()
  compoundedTargetMinutes!: number;

  @ApiPropertyOptional({ nullable: true })
  overallAvgMinutes!: number | null;

  @ApiPropertyOptional({ nullable: true })
  overallP90Minutes!: number | null;

  @ApiProperty({ type: [DailyWaitingTimePointDto] })
  daily!: DailyWaitingTimePointDto[];
}

export class PrescriptionStatusCountDto {
  @ApiProperty({ enum: PrescriptionStatus })
  status!: PrescriptionStatus;

  @ApiProperty()
  count!: number;
}

export class TopDispensedDrugDto {
  @ApiProperty()
  drugId!: string;

  @ApiProperty()
  sku!: string;

  @ApiProperty()
  genericName!: string;

  @ApiProperty()
  totalUnitsDispensed!: number;

  @ApiProperty()
  dispenseMovementCount!: number;
}

export class StockAlertItemDto {
  @ApiProperty()
  drugId!: string;

  @ApiProperty()
  sku!: string;

  @ApiProperty()
  genericName!: string;

  @ApiProperty()
  reorderLevel!: number;

  @ApiProperty()
  availableQuantity!: number;

  @ApiProperty({ enum: ['STOCK_OUT', 'LOW_STOCK'] })
  severity!: 'STOCK_OUT' | 'LOW_STOCK';
}

export class NearExpiryBatchRiskDto {
  @ApiProperty()
  batchId!: string;

  @ApiProperty()
  batchNumber!: string;

  @ApiProperty()
  drugId!: string;

  @ApiProperty()
  drugName!: string;

  @ApiProperty()
  expiryDate!: string;

  @ApiProperty()
  daysUntilExpiry!: number;

  @ApiProperty()
  quantityOnHand!: number;

  @ApiProperty()
  unitPrice!: number;

  @ApiProperty()
  estimatedValueAtRisk!: number;

  @ApiProperty({ enum: BatchStatus })
  status!: BatchStatus;
}

export class NearExpirySummaryDto {
  @ApiProperty()
  totalEstimatedValueAtRisk!: number;

  @ApiProperty({ type: [NearExpiryBatchRiskDto] })
  batches!: NearExpiryBatchRiskDto[];
}

export class PickupMetricsDto {
  @ApiProperty()
  totalCapacity!: number;

  @ApiProperty()
  totalBooked!: number;

  @ApiProperty()
  utilizationPercent!: number;

  @ApiProperty()
  completedCount!: number;

  @ApiProperty()
  noShowCount!: number;

  @ApiProperty()
  cancelledCount!: number;

  @ApiProperty()
  activeCount!: number;

  @ApiProperty()
  noShowRatePercent!: number;
}

export class ControlledMovementBreakdownDto {
  @ApiProperty({ enum: LedgerMovementType })
  movementType!: LedgerMovementType;

  @ApiProperty()
  totalQuantity!: number;

  @ApiProperty()
  entryCount!: number;
}

export class ControlledDrugSummaryDto {
  @ApiProperty()
  totalControlledPrescriptionsDispensed!: number;

  @ApiProperty({ type: [ControlledMovementBreakdownDto] })
  movementsByType!: ControlledMovementBreakdownDto[];
}

export class ColdChainTimelinePointDto {
  @ApiProperty()
  bucketTime!: string;

  @ApiProperty()
  avgCelsius!: number;

  @ApiProperty()
  minCelsius!: number;

  @ApiProperty()
  maxCelsius!: number;

  @ApiProperty()
  readingCount!: number;

  @ApiProperty()
  hasOutOfRange!: boolean;
}

export class ColdChainTimelineExcursionDto {
  @ApiProperty()
  id!: string;

  @ApiProperty({ enum: ['ACTIVE', 'RESOLVED'] })
  status!: 'ACTIVE' | 'RESOLVED';

  @ApiProperty()
  startedAt!: string;

  @ApiPropertyOptional({ nullable: true })
  resolvedAt!: string | null;

  @ApiProperty()
  peakTemperatureCelsius!: number;

  @ApiProperty()
  minTemperatureCelsius!: number;
}

export class ColdChainTimelineDto {
  @ApiPropertyOptional({ nullable: true })
  refrigeratorId!: string | null;

  @ApiPropertyOptional({ nullable: true })
  refrigeratorCode!: string | null;

  @ApiPropertyOptional({ nullable: true })
  refrigeratorName!: string | null;

  @ApiProperty()
  minSafeCelsius!: number;

  @ApiProperty()
  maxSafeCelsius!: number;

  @ApiProperty({ type: [ColdChainTimelinePointDto] })
  points!: ColdChainTimelinePointDto[];

  @ApiProperty({ type: [ColdChainTimelineExcursionDto] })
  excursions!: ColdChainTimelineExcursionDto[];
}

export class AdminDashboardAnalyticsDto {
  @ApiProperty()
  pharmacyId!: string;

  @ApiProperty()
  pharmacyName!: string;

  @ApiProperty()
  days!: number;

  @ApiProperty({ type: WaitingTimeMetricsDto })
  waitingTime!: WaitingTimeMetricsDto;

  @ApiProperty({ type: [PrescriptionStatusCountDto] })
  prescriptionsByStatus!: PrescriptionStatusCountDto[];

  @ApiProperty({ type: [TopDispensedDrugDto] })
  topDispensedDrugs!: TopDispensedDrugDto[];

  @ApiProperty({ type: [StockAlertItemDto] })
  stockAlerts!: StockAlertItemDto[];

  @ApiProperty({ type: NearExpirySummaryDto })
  nearExpiry!: NearExpirySummaryDto;

  @ApiProperty({ type: PickupMetricsDto })
  pickupMetrics!: PickupMetricsDto;

  @ApiProperty({ type: ControlledDrugSummaryDto })
  controlledDrugSummary!: ControlledDrugSummaryDto;

  @ApiProperty({ type: ColdChainTimelineDto })
  coldChainTimeline!: ColdChainTimelineDto;
}
