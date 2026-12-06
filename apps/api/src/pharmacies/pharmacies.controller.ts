import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { PharmacySummaryDto } from './dto/pharmacy-summary.dto';
import { PharmaciesService } from './pharmacies.service';

@ApiTags('Pharmacies')
@ApiBearerAuth('access-token')
@Controller('pharmacies')
export class PharmaciesController {
  constructor(private readonly pharmaciesService: PharmaciesService) {}

  @Get()
  @Roles(UserRole.PATIENT, UserRole.DOCTOR, UserRole.PHARMACIST, UserRole.PHARMACY_ADMIN)
  @ApiOperation({ summary: 'List active pharmacy depots' })
  @ApiOkResponse({ type: [PharmacySummaryDto] })
  listActive(): Promise<PharmacySummaryDto[]> {
    return this.pharmaciesService.listActive();
  }

  @Get(':id')
  @Roles(UserRole.PHARMACIST, UserRole.PHARMACY_ADMIN)
  @ApiOperation({ summary: 'Get pharmacy depot details (scoped to staff pharmacy)' })
  @ApiOkResponse({ type: PharmacySummaryDto })
  findOne(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<PharmacySummaryDto> {
    return this.pharmaciesService.findByIdForStaff(id, actor);
  }
}
