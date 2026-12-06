import { ApiPropertyOptional } from '@nestjs/swagger';
import { DrugForm } from '@prisma/client';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

export class UpdateDrugDto {
  @ApiPropertyOptional({ example: 'FF-STD-099' })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  sku?: string;

  @ApiPropertyOptional({ example: 'Loratadina' })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  genericName?: string;

  @ApiPropertyOptional({ enum: DrugForm })
  @IsOptional()
  @IsEnum(DrugForm)
  form?: DrugForm;

  @ApiPropertyOptional({ example: '10 mg' })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  strength?: string;

  @ApiPropertyOptional({ example: 'tablet' })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(32)
  unit?: string;

  @ApiPropertyOptional({ example: 'ANTIHISTAMINE' })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  drugClass?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isControlled?: boolean;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsInt()
  @Min(1)
  maxControlledQuantity?: number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  requiresColdChain?: boolean;

  @ApiPropertyOptional({ minimum: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  reorderLevel?: number;

  @ApiPropertyOptional({ minimum: 0 })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  unitPrice?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
