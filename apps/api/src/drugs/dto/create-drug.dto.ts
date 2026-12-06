import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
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

export class CreateDrugDto {
  @ApiProperty({ example: 'FF-STD-099' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  sku!: string;

  @ApiProperty({ example: 'Loratadina' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  genericName!: string;

  @ApiProperty({ enum: DrugForm, example: DrugForm.TABLET })
  @IsEnum(DrugForm)
  form!: DrugForm;

  @ApiProperty({ example: '10 mg' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  strength!: string;

  @ApiPropertyOptional({ example: 'tablet', default: 'unit' })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(32)
  unit?: string;

  @ApiProperty({ example: 'ANTIHISTAMINE' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  drugClass!: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  isControlled?: boolean;

  @ApiPropertyOptional({ nullable: true, example: null })
  @IsOptional()
  @IsInt()
  @Min(1)
  maxControlledQuantity?: number | null;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  requiresColdChain?: boolean;

  @ApiPropertyOptional({ default: 20, minimum: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  reorderLevel?: number;

  @ApiPropertyOptional({ default: 0, minimum: 0, example: 1500 })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  unitPrice?: number;
}
