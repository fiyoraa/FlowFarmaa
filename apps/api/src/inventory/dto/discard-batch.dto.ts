import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class DiscardBatchDto {
  @ApiProperty({ example: 'Damaged packaging discovered during inspection' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(240)
  reason!: string;
}
