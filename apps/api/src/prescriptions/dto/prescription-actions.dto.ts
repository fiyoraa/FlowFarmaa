import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PrescriptionStatus } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

function parseOptionalBoolean(value: unknown): unknown {
  if (value === 'true') return true;
  if (value === 'false') return false;
  return value;
}

export class VerifyPrescriptionDto {
  @ApiPropertyOptional({
    example: 'Patient tolerated prior short course under specialist monitoring',
    description: 'Required when allergy conflict or MAJOR interaction is present',
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  overrideReason?: string;
}

export class RejectPrescriptionDto {
  @ApiProperty({ example: 'Dosage exceeds maximum safe daily limit' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  reason!: string;
}

export class CancelPrescriptionDto {
  @ApiPropertyOptional({ example: 'Patient switched to alternative outpatient therapy' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

export class ListPrescriptionsQueryDto {
  @ApiPropertyOptional({ enum: PrescriptionStatus })
  @IsOptional()
  @IsEnum(PrescriptionStatus)
  status?: PrescriptionStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }) => parseOptionalBoolean(value))
  @IsBoolean()
  isCompounded?: boolean;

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
