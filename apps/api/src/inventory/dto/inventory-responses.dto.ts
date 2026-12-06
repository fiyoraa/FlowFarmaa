import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { BatchStatus, DrugForm, LedgerMovementType, StorageLocationType } from '@prisma/client';
import { PaginationMetaDto } from '../../drugs/dto/drug-response.dto';

export class StorageLocationSummaryDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  code!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty({ enum: StorageLocationType })
  locationType!: StorageLocationType;

  @ApiPropertyOptional({ nullable: true })
  refrigeratorId!: string | null;

  @ApiPropertyOptional({ nullable: true })
  refrigeratorCode!: string | null;
}

export class BatchDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  pharmacyId!: string;

  @ApiProperty()
  drugId!: string;

  @ApiProperty()
  drugSku!: string;

  @ApiProperty()
  drugName!: string;

  @ApiProperty()
  storageLocationId!: string;

  @ApiProperty()
  storageLocationCode!: string;

  @ApiPropertyOptional({ nullable: true })
  refrigeratorId!: string | null;

  @ApiProperty()
  batchNumber!: string;

  @ApiPropertyOptional({ nullable: true })
  manufacturedDate!: Date | null;

  @ApiProperty()
  expiryDate!: Date;

  @ApiProperty()
  quantityOnHand!: number;

  @ApiProperty()
  quantityReserved!: number;

  @ApiProperty()
  availableQuantity!: number;

  @ApiProperty({ enum: BatchStatus })
  status!: BatchStatus;

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;
}

export class PaginatedBatchesResponseDto {
  @ApiProperty({ type: [BatchDto] })
  items!: BatchDto[];

  @ApiProperty({ type: PaginationMetaDto })
  meta!: PaginationMetaDto;
}

export class StockLedgerEntryDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  batchId!: string;

  @ApiProperty()
  batchNumber!: string;

  @ApiProperty()
  drugId!: string;

  @ApiProperty()
  drugName!: string;

  @ApiProperty()
  pharmacyId!: string;

  @ApiProperty({ enum: LedgerMovementType })
  movementType!: LedgerMovementType;

  @ApiProperty()
  quantity!: number;

  @ApiProperty()
  onHandDelta!: number;

  @ApiProperty()
  reservedDelta!: number;

  @ApiProperty()
  balanceOnHandAfter!: number;

  @ApiProperty()
  balanceReservedAfter!: number;

  @ApiPropertyOptional({ nullable: true })
  performedByUserId!: string | null;

  @ApiPropertyOptional({ nullable: true })
  prescriptionId!: string | null;

  @ApiPropertyOptional({ nullable: true })
  reservationId!: string | null;

  @ApiPropertyOptional({ nullable: true })
  excursionEventId!: string | null;

  @ApiProperty()
  reason!: string;

  @ApiProperty()
  createdAt!: Date;
}

export class PaginatedLedgerResponseDto {
  @ApiProperty({ type: [StockLedgerEntryDto] })
  items!: StockLedgerEntryDto[];

  @ApiProperty({ type: PaginationMetaDto })
  meta!: PaginationMetaDto;
}

export class DrugStockOverviewItemDto {
  @ApiProperty()
  drugId!: string;

  @ApiProperty()
  sku!: string;

  @ApiProperty()
  genericName!: string;

  @ApiProperty({ enum: DrugForm })
  form!: DrugForm;

  @ApiProperty()
  strength!: string;

  @ApiProperty()
  unit!: string;

  @ApiProperty()
  requiresColdChain!: boolean;

  @ApiProperty()
  isControlled!: boolean;

  @ApiProperty()
  reorderLevel!: number;

  @ApiProperty()
  totalOnHand!: number;

  @ApiProperty()
  totalReserved!: number;

  @ApiProperty()
  totalAvailable!: number;

  @ApiProperty()
  isLowStock!: boolean;

  @ApiProperty()
  activeBatchCount!: number;

  @ApiPropertyOptional({ nullable: true })
  earliestExpiryDate!: Date | null;
}

export class PaginatedOverviewResponseDto {
  @ApiProperty({ type: [DrugStockOverviewItemDto] })
  items!: DrugStockOverviewItemDto[];

  @ApiProperty({ type: PaginationMetaDto })
  meta!: PaginationMetaDto;
}
