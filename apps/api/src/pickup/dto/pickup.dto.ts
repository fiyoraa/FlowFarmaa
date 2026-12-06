import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PickupBookingStatus } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { PaginationMetaDto } from '../../drugs/dto/drug-response.dto';

function parseOptionalBoolean(value: unknown): unknown {
  if (value === 'true') return true;
  if (value === 'false') return false;
  return value;
}

export class CreatePickupCounterDto {
  @ApiProperty({ example: 'CTR-A3' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(32)
  code!: string;

  @ApiProperty({ example: 'Depot A Fast-Track Counter 3' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name!: string;
}

export class UpdatePickupCounterDto {
  @ApiPropertyOptional({ example: 'Depot A Updated Counter' })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class CreatePickupSlotDto {
  @ApiProperty()
  @IsUUID()
  counterId!: string;

  @ApiProperty({ example: '2026-12-08', description: 'YYYY-MM-DD' })
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'slotDate must be YYYY-MM-DD' })
  slotDate!: string;

  @ApiProperty({ example: '2026-12-08T03:00:00.000Z' })
  @IsDateString()
  startTime!: string;

  @ApiProperty({ example: '2026-12-08T04:00:00.000Z' })
  @IsDateString()
  endTime!: string;

  @ApiProperty({ minimum: 1, example: 10 })
  @IsInt()
  @Min(1)
  capacity!: number;
}

export class UpdatePickupSlotDto {
  @ApiPropertyOptional({ minimum: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  capacity?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class ListPickupSlotsQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  pharmacyId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  counterId?: string;

  @ApiPropertyOptional({ example: '2026-12-08' })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'date must be YYYY-MM-DD' })
  date?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }) => parseOptionalBoolean(value))
  @IsBoolean()
  availableOnly?: boolean;
}

export class CreatePickupBookingDto {
  @ApiProperty()
  @IsUUID()
  prescriptionId!: string;

  @ApiProperty()
  @IsUUID()
  slotId!: string;
}

export class CancelPickupBookingDto {
  @ApiPropertyOptional({ example: 'Unable to visit hospital today' })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  reason?: string;
}

export class ListPickupBookingsQueryDto {
  @ApiPropertyOptional({ enum: PickupBookingStatus })
  @IsOptional()
  @IsEnum(PickupBookingStatus)
  status?: PickupBookingStatus;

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

export class PickupCounterDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  pharmacyId!: string;

  @ApiProperty()
  code!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty()
  isActive!: boolean;
}

export class PickupSlotDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  counterId!: string;

  @ApiProperty()
  counterCode!: string;

  @ApiProperty()
  counterName!: string;

  @ApiProperty()
  pharmacyId!: string;

  @ApiProperty()
  slotDate!: Date;

  @ApiProperty()
  startTime!: Date;

  @ApiProperty()
  endTime!: Date;

  @ApiProperty()
  capacity!: number;

  @ApiProperty()
  booked!: number;

  @ApiProperty()
  remainingCapacity!: number;

  @ApiProperty()
  isActive!: boolean;
}

export class PickupBookingDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  bookingCode!: string;

  @ApiProperty()
  prescriptionId!: string;

  @ApiProperty()
  prescriptionNumber!: string;

  @ApiProperty()
  slotId!: string;

  @ApiProperty()
  counterCode!: string;

  @ApiProperty()
  counterName!: string;

  @ApiProperty()
  slotStartTime!: Date;

  @ApiProperty()
  slotEndTime!: Date;

  @ApiProperty()
  patientId!: string;

  @ApiProperty({ enum: PickupBookingStatus })
  status!: PickupBookingStatus;

  @ApiProperty()
  isAtRisk!: boolean;

  @ApiPropertyOptional({ nullable: true })
  atRiskReason!: string | null;

  @ApiPropertyOptional({ nullable: true })
  checkedInAt!: Date | null;

  @ApiPropertyOptional({ nullable: true })
  completedAt!: Date | null;

  @ApiPropertyOptional({ nullable: true })
  cancelledAt!: Date | null;

  @ApiPropertyOptional({ nullable: true })
  cancelReason!: string | null;

  @ApiProperty()
  createdAt!: Date;
}

export class PaginatedPickupBookingsResponseDto {
  @ApiProperty({ type: [PickupBookingDto] })
  items!: PickupBookingDto[];

  @ApiProperty({ type: PaginationMetaDto })
  meta!: PaginationMetaDto;
}
