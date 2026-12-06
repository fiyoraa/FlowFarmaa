import { ApiProperty } from '@nestjs/swagger';
import { IsInt, IsNotEmpty, IsString, MaxLength, Min } from 'class-validator';

export class ReceiveStockDto {
  @ApiProperty({ minimum: 1, example: 50 })
  @IsInt()
  @Min(1)
  quantity!: number;

  @ApiProperty({ example: 'Additional shipment PO-2026-19' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(240)
  reason!: string;
}
