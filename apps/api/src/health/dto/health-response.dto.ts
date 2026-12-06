import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class ServiceStatusDto {
  @ApiProperty({ enum: ['up', 'down'], example: 'up' })
  status!: 'up' | 'down';

  @ApiPropertyOptional({ example: 4 })
  latencyMs?: number;

  @ApiPropertyOptional({ example: 'PostgreSQL unreachable' })
  message?: string;
}

export class ApiServiceStatusDto {
  @ApiProperty({ enum: ['up'], example: 'up' })
  status!: 'up';
}

export class HealthServicesDto {
  @ApiProperty({ type: ApiServiceStatusDto })
  api!: ApiServiceStatusDto;

  @ApiProperty({ type: ServiceStatusDto })
  postgres!: ServiceStatusDto;

  @ApiProperty({ type: ServiceStatusDto })
  mongodb!: ServiceStatusDto;
}

export class HealthResponseDto {
  @ApiProperty({ enum: ['ok', 'degraded'], example: 'ok' })
  status!: 'ok' | 'degraded';

  @ApiProperty({ example: '2026-12-07T00:00:00.000Z' })
  timestamp!: string;

  @ApiProperty({ type: HealthServicesDto })
  services!: HealthServicesDto;
}
