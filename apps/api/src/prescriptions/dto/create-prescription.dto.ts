import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export class CreatePrescriptionItemDto {
  @ApiProperty()
  @IsUUID()
  drugId!: string;

  @ApiProperty({ example: '500 mg' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  dose!: string;

  @ApiProperty({ example: '3x daily' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  frequency!: string;

  @ApiProperty({ minimum: 1, example: 15 })
  @IsInt()
  @Min(1)
  quantity!: number;

  @ApiProperty({ example: 'Take after meals for 5 days' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(240)
  instructions!: string;
}

export class CreatePrescriptionDto {
  @ApiProperty()
  @IsUUID()
  pharmacyId!: string;

  @ApiProperty()
  @IsUUID()
  patientId!: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  isCompounded?: boolean;

  @ApiPropertyOptional({ example: 'Outpatient respiratory follow-up' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  clinicalNotes?: string;

  @ApiProperty({ type: [CreatePrescriptionItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CreatePrescriptionItemDto)
  items!: CreatePrescriptionItemDto[];
}
