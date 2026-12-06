import { ApiProperty } from '@nestjs/swagger';
import { IsInt, IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class AdjustStockDto {
  @ApiProperty({ example: -2, description: 'Signed quantity delta (cannot be 0)' })
  @IsInt()
  delta!: number;

  @ApiProperty({ example: 'Monthly stock opname count variance' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(240)
  reason!: string;
}
