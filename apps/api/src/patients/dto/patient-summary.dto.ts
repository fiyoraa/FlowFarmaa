import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { AllergySeverity } from '@prisma/client';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { PaginationMetaDto } from '../../drugs/dto/drug-response.dto';

export class ListPatientsQueryDto {
  @ApiPropertyOptional({ description: 'Search by MRN or full name' })
  @IsOptional()
  @IsString()
  search?: string;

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

export class PatientAllergyDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  allergen!: string;

  @ApiPropertyOptional({ nullable: true })
  drugId!: string | null;

  @ApiProperty({ enum: AllergySeverity })
  severity!: AllergySeverity;

  @ApiPropertyOptional({ nullable: true })
  reactionNote!: string | null;
}

export class PatientSummaryDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  medicalRecordNumber!: string;

  @ApiProperty()
  fullName!: string;

  @ApiProperty()
  dateOfBirth!: Date;

  @ApiPropertyOptional({ nullable: true })
  phone!: string | null;

  @ApiProperty({ type: [PatientAllergyDto] })
  allergies!: PatientAllergyDto[];
}

export class PaginatedPatientsResponseDto {
  @ApiProperty({ type: [PatientSummaryDto] })
  items!: PatientSummaryDto[];

  @ApiProperty({ type: PaginationMetaDto })
  meta!: PaginationMetaDto;
}
