import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  AllergySeverity,
  InteractionSeverity,
  PrescriptionStatus,
  ReservationStatus,
} from '@prisma/client';
import { PaginationMetaDto } from '../../drugs/dto/drug-response.dto';

export class ReservationAllocationDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  batchId!: string;

  @ApiPropertyOptional({ nullable: true })
  batchNumber?: string | null;

  @ApiProperty()
  quantity!: number;

  @ApiProperty({ enum: ReservationStatus })
  status!: ReservationStatus;
}

export class PrescriptionItemSummaryDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  drugId!: string;

  @ApiPropertyOptional({ nullable: true })
  drugSku?: string | null;

  @ApiPropertyOptional({ nullable: true })
  drugName?: string | null;

  @ApiPropertyOptional({ nullable: true })
  drugStrength?: string | null;

  @ApiPropertyOptional()
  isControlled?: boolean;

  @ApiProperty()
  dose!: string;

  @ApiProperty()
  frequency!: string;

  @ApiProperty()
  quantity!: number;

  @ApiProperty()
  instructions!: string;

  @ApiPropertyOptional({ type: [ReservationAllocationDto] })
  reservations?: ReservationAllocationDto[];
}

export class PrescriptionStatusHistoryDto {
  @ApiProperty()
  id!: string;

  @ApiPropertyOptional({ enum: PrescriptionStatus, nullable: true })
  fromStatus!: PrescriptionStatus | null;

  @ApiProperty({ enum: PrescriptionStatus })
  toStatus!: PrescriptionStatus;

  @ApiPropertyOptional({ nullable: true })
  changedByUserId!: string | null;

  @ApiPropertyOptional({ nullable: true })
  reason!: string | null;

  @ApiProperty()
  changedAt!: Date;
}

export class ServiceTimeSummaryDto {
  @ApiProperty()
  targetMinutes!: number;

  @ApiPropertyOptional({ nullable: true })
  waitingMinutes!: number | null;

  @ApiPropertyOptional({ nullable: true })
  withinTarget!: boolean | null;
}

export class PrescriptionDetailDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  prescriptionNumber!: string;

  @ApiProperty()
  pharmacyId!: string;

  @ApiProperty()
  patientId!: string;

  @ApiPropertyOptional({ nullable: true })
  patientName?: string | null;

  @ApiPropertyOptional({ nullable: true })
  patientMrn?: string | null;

  @ApiProperty()
  doctorId!: string;

  @ApiProperty({ enum: PrescriptionStatus })
  status!: PrescriptionStatus;

  @ApiProperty()
  isCompounded!: boolean;

  @ApiPropertyOptional({ nullable: true })
  clinicalNotes?: string | null;

  @ApiPropertyOptional({ nullable: true })
  rejectionReason?: string | null;

  @ApiPropertyOptional({ nullable: true })
  safetyOverrideReason?: string | null;

  @ApiPropertyOptional({ nullable: true })
  verifiedById?: string | null;

  @ApiPropertyOptional({ nullable: true })
  controlledApprovedById?: string | null;

  @ApiPropertyOptional({ nullable: true })
  dispensedById?: string | null;

  @ApiProperty()
  submittedAt!: Date;

  @ApiPropertyOptional({ nullable: true })
  verifiedAt?: Date | null;

  @ApiPropertyOptional({ nullable: true })
  preparingAt?: Date | null;

  @ApiPropertyOptional({ nullable: true })
  readyAt?: Date | null;

  @ApiPropertyOptional({ nullable: true })
  dispensedAt?: Date | null;

  @ApiProperty()
  expiresAt!: Date;

  @ApiPropertyOptional({ type: ServiceTimeSummaryDto })
  serviceTime?: ServiceTimeSummaryDto;

  @ApiProperty({ type: [PrescriptionItemSummaryDto] })
  items!: PrescriptionItemSummaryDto[];

  @ApiPropertyOptional({ type: [PrescriptionStatusHistoryDto] })
  statusHistory?: PrescriptionStatusHistoryDto[];
}

export class AllergyConflictWarningDto {
  @ApiProperty()
  drugId!: string;

  @ApiProperty()
  drugName!: string;

  @ApiProperty()
  allergen!: string;

  @ApiProperty({ enum: AllergySeverity })
  severity!: AllergySeverity;

  @ApiPropertyOptional({ nullable: true })
  reactionNote!: string | null;
}

export class DrugInteractionWarningDto {
  @ApiProperty()
  drugAId!: string;

  @ApiProperty()
  drugAName!: string;

  @ApiProperty()
  drugBId!: string;

  @ApiProperty()
  drugBName!: string;

  @ApiProperty({ enum: InteractionSeverity })
  severity!: InteractionSeverity;

  @ApiProperty()
  note!: string;
}

export class ItemStockCheckDto {
  @ApiProperty()
  drugId!: string;

  @ApiProperty()
  drugName!: string;

  @ApiProperty()
  requestedQuantity!: number;

  @ApiProperty()
  eligibleAvailableQuantity!: number;

  @ApiProperty()
  hasSufficientStock!: boolean;
}

export class SafetyCheckResponseDto {
  @ApiProperty()
  prescriptionId!: string;

  @ApiProperty({ type: [AllergyConflictWarningDto] })
  allergyConflicts!: AllergyConflictWarningDto[];

  @ApiProperty({ type: [DrugInteractionWarningDto] })
  interactions!: DrugInteractionWarningDto[];

  @ApiProperty()
  requiresOverride!: boolean;

  @ApiProperty()
  hasControlledDrugs!: boolean;

  @ApiProperty({ type: [ItemStockCheckDto] })
  stockChecks!: ItemStockCheckDto[];
}

export class VerificationResultDto {
  @ApiProperty({ type: PrescriptionDetailDto })
  prescription!: PrescriptionDetailDto;

  @ApiProperty({ type: [DrugInteractionWarningDto] })
  warnings!: DrugInteractionWarningDto[];

  @ApiProperty()
  overrideApplied!: boolean;
}

export class PaginatedPrescriptionsResponseDto {
  @ApiProperty({ type: [PrescriptionDetailDto] })
  items!: PrescriptionDetailDto[];

  @ApiProperty({ type: PaginationMetaDto })
  meta!: PaginationMetaDto;
}
