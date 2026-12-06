import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateBatchDto {
  @ApiProperty()
  @IsUUID()
  drugId!: string;

  @ApiProperty()
  @IsUUID()
  storageLocationId!: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsUUID()
  refrigeratorId?: string | null;

  @ApiProperty({ example: 'BATCH-2026-001' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  batchNumber!: string;

  @ApiPropertyOptional({ example: '2026-06-01', description: 'YYYY-MM-DD' })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'manufacturedDate must be in YYYY-MM-DD format',
  })
  manufacturedDate?: string;

  @ApiProperty({ example: '2027-12-31', description: 'YYYY-MM-DD' })
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'expiryDate must be in YYYY-MM-DD format',
  })
  expiryDate!: string;

  @ApiProperty({ minimum: 0, example: 100 })
  @IsInt()
  @Min(0)
  initialQuantity!: number;

  @ApiPropertyOptional({ example: 'Supplier delivery PO-2026-11' })
  @IsOptional()
  @IsString()
  @MaxLength(240)
  receiveReason?: string;
}
