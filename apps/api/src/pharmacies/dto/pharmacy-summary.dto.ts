import { ApiProperty } from '@nestjs/swagger';

export class PharmacySummaryDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  code!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty()
  hospitalName!: string;

  @ApiProperty()
  location!: string;

  @ApiProperty()
  isActive!: boolean;
}
