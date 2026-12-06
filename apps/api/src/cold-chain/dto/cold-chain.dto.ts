import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsISO8601,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

function parseOptionalBoolean(value: unknown): unknown {
  if (value === 'true') return true;
  if (value === 'false') return false;
  return value;
}

export class SensorReadingItemDto {
  @ApiProperty({ example: 5.2, description: 'Temperature reading in Celsius' })
  @Type(() => Number)
  @IsNumber()
  @Min(-100)
  @Max(100)
  temperatureCelsius!: number;

  @ApiPropertyOptional({
    example: '2026-12-07T02:30:00.000Z',
    description: 'ISO-8601 timestamp when the reading was measured (defaults to server time)',
  })
  @IsOptional()
  @IsISO8601()
  recordedAt?: string;
}

export class IngestReadingsDto {
  @ApiPropertyOptional({ example: 5.2, description: 'Single reading temperature in Celsius' })
  @ValidateIf((dto: IngestReadingsDto) => !dto.readings || dto.readings.length === 0)
  @Type(() => Number)
  @IsNumber()
  @Min(-100)
  @Max(100)
  temperatureCelsius?: number;

  @ApiPropertyOptional({ example: '2026-12-07T02:30:00.000Z' })
  @IsOptional()
  @IsISO8601()
  recordedAt?: string;

  @ApiPropertyOptional({
    type: [SensorReadingItemDto],
    description: 'Batch of readings ordered or unordered by recordedAt',
  })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => SensorReadingItemDto)
  readings?: SensorReadingItemDto[];
}

export class CreateRefrigeratorDto {
  @ApiProperty({ example: 'FRIDGE-A3' })
  @IsString()
  @MinLength(2)
  @MaxLength(40)
  code!: string;

  @ApiProperty({ example: 'Depot A Backup Biologics Fridge' })
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name!: string;

  @ApiPropertyOptional({ default: 2.0 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(-50)
  @Max(50)
  minTempCelsius?: number = 2.0;

  @ApiPropertyOptional({ default: 8.0 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(-50)
  @Max(50)
  maxTempCelsius?: number = 8.0;

  @ApiPropertyOptional({ default: 30 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1440)
  maxExcursionMinutes?: number = 30;
}

export enum ExcursionResolutionAction {
  DISCARD = 'DISCARD',
  RELEASE = 'RELEASE',
}

export class ResolveExcursionBatchDto {
  @ApiProperty({ enum: ExcursionResolutionAction })
  @IsEnum(ExcursionResolutionAction)
  action!: ExcursionResolutionAction;

  @ApiProperty({ example: 'Manufacturer stability data confirms potency within excursion limits' })
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason!: string;
}

export class ListReadingsQueryDto {
  @ApiPropertyOptional({ description: 'ISO-8601 start timestamp' })
  @IsOptional()
  @IsISO8601()
  from?: string;

  @ApiPropertyOptional({ description: 'ISO-8601 end timestamp' })
  @IsOptional()
  @IsISO8601()
  to?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }) => parseOptionalBoolean(value))
  @IsBoolean()
  outOfRangeOnly?: boolean;

  @ApiPropertyOptional({ default: 100, minimum: 1, maximum: 500 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(500)
  limit: number = 100;
}

export class ListExcursionsQueryDto {
  @ApiPropertyOptional({ enum: ['ACTIVE', 'RESOLVED'] })
  @IsOptional()
  @IsIn(['ACTIVE', 'RESOLVED'])
  status?: 'ACTIVE' | 'RESOLVED';

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  refrigeratorId?: string;

  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @ApiPropertyOptional({ default: 20, minimum: 1, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit: number = 20;
}

export class RefrigeratorSummaryDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  pharmacyId!: string;

  @ApiProperty()
  storageLocationId!: string;

  @ApiProperty()
  code!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty()
  minTempCelsius!: number;

  @ApiProperty()
  maxTempCelsius!: number;

  @ApiProperty()
  maxExcursionMinutes!: number;

  @ApiProperty()
  isActive!: boolean;

  @ApiProperty()
  activeBatchCount!: number;

  @ApiProperty()
  quarantinedBatchCount!: number;

  @ApiPropertyOptional({ nullable: true })
  activeExcursionId!: string | null;

  @ApiProperty()
  createdAt!: Date;
}

export class CreateRefrigeratorResponseDto {
  @ApiProperty({ type: RefrigeratorSummaryDto })
  refrigerator!: RefrigeratorSummaryDto;

  @ApiProperty({ description: 'Plaintext x-sensor-key returned once upon creation' })
  rawSensorApiKey!: string;
}

export class TemperatureLogDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  refrigeratorId!: string;

  @ApiProperty()
  pharmacyId!: string;

  @ApiProperty()
  temperatureCelsius!: number;

  @ApiProperty()
  minSafeCelsius!: number;

  @ApiProperty()
  maxSafeCelsius!: number;

  @ApiProperty()
  isOutOfRange!: boolean;

  @ApiProperty()
  recordedAt!: Date;

  @ApiProperty()
  ingestedAt!: Date;
}

export class ExcursionBatchResolutionDto {
  @ApiProperty()
  batchId!: string;

  @ApiProperty({ enum: ['DISCARD', 'RELEASE'] })
  action!: 'DISCARD' | 'RELEASE';

  @ApiProperty()
  reason!: string;

  @ApiProperty()
  resolvedByUserId!: string;

  @ApiProperty()
  resolvedAt!: Date;
}

export class ExcursionEventDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  refrigeratorId!: string;

  @ApiPropertyOptional({ nullable: true })
  refrigeratorCode!: string | null;

  @ApiProperty()
  pharmacyId!: string;

  @ApiProperty({ enum: ['ACTIVE', 'RESOLVED'] })
  status!: 'ACTIVE' | 'RESOLVED';

  @ApiProperty()
  startedAt!: Date;

  @ApiProperty()
  detectedAt!: Date;

  @ApiPropertyOptional({ nullable: true })
  resolvedAt!: Date | null;

  @ApiProperty()
  peakTemperatureCelsius!: number;

  @ApiProperty()
  minTemperatureCelsius!: number;

  @ApiProperty()
  thresholdMinCelsius!: number;

  @ApiProperty()
  thresholdMaxCelsius!: number;

  @ApiProperty({ type: [String] })
  quarantinedBatchIds!: string[];

  @ApiProperty()
  reallocatedReservationCount!: number;

  @ApiProperty({ type: [String] })
  needsAttentionPrescriptionIds!: string[];

  @ApiProperty({ type: [ExcursionBatchResolutionDto] })
  resolutions!: ExcursionBatchResolutionDto[];
}

export class ExcursionPaginationMetaDto {
  @ApiProperty()
  page!: number;

  @ApiProperty()
  limit!: number;

  @ApiProperty()
  total!: number;

  @ApiProperty()
  totalPages!: number;
}

export class PaginatedExcursionsResponseDto {
  @ApiProperty({ type: [ExcursionEventDto] })
  items!: ExcursionEventDto[];

  @ApiProperty({ type: ExcursionPaginationMetaDto })
  meta!: ExcursionPaginationMetaDto;
}

export class IngestReadingsResponseDto {
  @ApiProperty()
  refrigeratorId!: string;

  @ApiProperty()
  refrigeratorCode!: string;

  @ApiProperty()
  ingestedCount!: number;

  @ApiProperty()
  excursionTriggered!: boolean;

  @ApiPropertyOptional({ nullable: true })
  activeExcursionId!: string | null;

  @ApiProperty()
  isCurrentlyOutOfRange!: boolean;

  @ApiProperty()
  continuousOutOfRangeMinutes!: number;

  @ApiProperty()
  quarantinedBatchCount!: number;

  @ApiProperty()
  reallocatedReservationCount!: number;

  @ApiProperty()
  needsAttentionPrescriptionCount!: number;
}
