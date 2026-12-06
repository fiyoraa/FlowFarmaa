import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { DrugForm } from '@prisma/client';

export class DrugResponseDto {
  @ApiProperty()
  id!: string;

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
  drugClass!: string;

  @ApiProperty()
  isControlled!: boolean;

  @ApiPropertyOptional({ nullable: true })
  maxControlledQuantity!: number | null;

  @ApiProperty()
  requiresColdChain!: boolean;

  @ApiProperty()
  reorderLevel!: number;

  @ApiProperty({ example: '1500.00' })
  unitPrice!: string;

  @ApiProperty()
  isActive!: boolean;

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;
}

export class PaginationMetaDto {
  @ApiProperty()
  page!: number;

  @ApiProperty()
  limit!: number;

  @ApiProperty()
  total!: number;

  @ApiProperty()
  totalPages!: number;
}

export class PaginatedDrugsResponseDto {
  @ApiProperty({ type: [DrugResponseDto] })
  items!: DrugResponseDto[];

  @ApiProperty({ type: PaginationMetaDto })
  meta!: PaginationMetaDto;
}

export function toDrugResponseDto(drug: {
  id: string;
  sku: string;
  genericName: string;
  form: DrugForm;
  strength: string;
  unit: string;
  drugClass: string;
  isControlled: boolean;
  maxControlledQuantity: number | null;
  requiresColdChain: boolean;
  reorderLevel: number;
  unitPrice: { toString(): string } | string | number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}): DrugResponseDto {
  return {
    id: drug.id,
    sku: drug.sku,
    genericName: drug.genericName,
    form: drug.form,
    strength: drug.strength,
    unit: drug.unit,
    drugClass: drug.drugClass,
    isControlled: drug.isControlled,
    maxControlledQuantity: drug.maxControlledQuantity,
    requiresColdChain: drug.requiresColdChain,
    reorderLevel: drug.reorderLevel,
    unitPrice:
      typeof drug.unitPrice === 'number' ? drug.unitPrice.toFixed(2) : drug.unitPrice.toString(),
    isActive: drug.isActive,
    createdAt: drug.createdAt,
    updatedAt: drug.updatedAt,
  };
}
