import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { Roles } from '../auth/decorators/roles.decorator';
import {
  ListPatientsQueryDto,
  PaginatedPatientsResponseDto,
  PatientSummaryDto,
} from './dto/patient-summary.dto';
import { PatientsService } from './patients.service';

@ApiTags('Patients')
@ApiBearerAuth('access-token')
@Controller('patients')
export class PatientsController {
  constructor(private readonly patientsService: PatientsService) {}

  @Get()
  @Roles(UserRole.DOCTOR, UserRole.PHARMACIST, UserRole.PHARMACY_ADMIN)
  @ApiOperation({ summary: 'Search outpatient directory with allergy summary' })
  @ApiOkResponse({ type: PaginatedPatientsResponseDto })
  list(@Query() query: ListPatientsQueryDto): Promise<PaginatedPatientsResponseDto> {
    return this.patientsService.list(query);
  }

  @Get(':id')
  @Roles(UserRole.DOCTOR, UserRole.PHARMACIST, UserRole.PHARMACY_ADMIN)
  @ApiOperation({ summary: 'Get patient profile and recorded allergies by ID' })
  @ApiOkResponse({ type: PatientSummaryDto })
  findOne(@Param('id', new ParseUUIDPipe()) id: string): Promise<PatientSummaryDto> {
    return this.patientsService.findById(id);
  }
}
