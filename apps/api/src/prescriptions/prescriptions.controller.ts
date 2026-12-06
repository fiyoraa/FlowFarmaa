import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { CreatePrescriptionDto } from './dto/create-prescription.dto';
import {
  CancelPrescriptionDto,
  ListPrescriptionsQueryDto,
  RejectPrescriptionDto,
  VerifyPrescriptionDto,
} from './dto/prescription-actions.dto';
import {
  PaginatedPrescriptionsResponseDto,
  PrescriptionDetailDto,
  SafetyCheckResponseDto,
  VerificationResultDto,
} from './dto/prescription-detail.dto';
import { PrescriptionsService } from './prescriptions.service';

@ApiTags('Prescriptions')
@ApiBearerAuth('access-token')
@Controller('prescriptions')
export class PrescriptionsController {
  constructor(private readonly prescriptionsService: PrescriptionsService) {}

  @Post()
  @Roles(UserRole.DOCTOR)
  @ApiOperation({ summary: 'Submit a new e-prescription for a patient (DOCTOR only)' })
  @ApiCreatedResponse({ type: PrescriptionDetailDto })
  create(
    @CurrentUser() actor: AuthenticatedUser,
    @Body() dto: CreatePrescriptionDto,
  ): Promise<PrescriptionDetailDto> {
    return this.prescriptionsService.create(actor, dto);
  }

  @Get()
  @Roles(UserRole.PATIENT, UserRole.DOCTOR, UserRole.PHARMACIST, UserRole.PHARMACY_ADMIN)
  @ApiOperation({ summary: 'List prescriptions scoped to caller role and pharmacy' })
  @ApiOkResponse({ type: PaginatedPrescriptionsResponseDto })
  list(
    @CurrentUser() actor: AuthenticatedUser,
    @Query() query: ListPrescriptionsQueryDto,
  ): Promise<PaginatedPrescriptionsResponseDto> {
    return this.prescriptionsService.listForActor(actor, query);
  }

  @Get(':id')
  @Roles(UserRole.PATIENT, UserRole.DOCTOR, UserRole.PHARMACIST, UserRole.PHARMACY_ADMIN)
  @ApiOperation({
    summary:
      'Get a prescription by ID (enforces patient ownership, doctor authorship, or pharmacy scope)',
  })
  @ApiOkResponse({ type: PrescriptionDetailDto })
  findOne(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<PrescriptionDetailDto> {
    return this.prescriptionsService.findByIdForActor(id, actor);
  }

  @Get(':id/safety-check')
  @Roles(UserRole.PHARMACIST, UserRole.PHARMACY_ADMIN)
  @ApiOperation({
    summary: 'Preview allergy conflicts, drug interactions, and FEFO stock availability',
  })
  @ApiOkResponse({ type: SafetyCheckResponseDto })
  previewSafety(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<SafetyCheckResponseDto> {
    return this.prescriptionsService.previewSafetyAndStock(actor, id);
  }

  @Post(':id/verify')
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.PHARMACIST, UserRole.PHARMACY_ADMIN)
  @ApiOperation({
    summary: 'Verify prescription, enforce safety checks, and reserve FEFO stock atomically',
  })
  @ApiOkResponse({ type: VerificationResultDto })
  verify(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Body() dto: VerifyPrescriptionDto,
  ): Promise<VerificationResultDto> {
    return this.prescriptionsService.verify(actor, id, dto);
  }

  @Post(':id/reject')
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.PHARMACIST, UserRole.PHARMACY_ADMIN)
  @ApiOperation({ summary: 'Reject a SUBMITTED prescription with reason' })
  @ApiOkResponse({ type: PrescriptionDetailDto })
  reject(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Body() dto: RejectPrescriptionDto,
  ): Promise<PrescriptionDetailDto> {
    return this.prescriptionsService.reject(actor, id, dto);
  }

  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.DOCTOR)
  @ApiOperation({ summary: 'Cancel an authored prescription and release any active reservations' })
  @ApiOkResponse({ type: PrescriptionDetailDto })
  cancel(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Body() dto: CancelPrescriptionDto,
  ): Promise<PrescriptionDetailDto> {
    return this.prescriptionsService.cancel(actor, id, dto);
  }

  @Post(':id/prepare')
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.PHARMACIST, UserRole.PHARMACY_ADMIN)
  @ApiOperation({ summary: 'Move VERIFIED prescription to PREPARING' })
  @ApiOkResponse({ type: PrescriptionDetailDto })
  prepare(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<PrescriptionDetailDto> {
    return this.prescriptionsService.markPreparing(actor, id);
  }

  @Post(':id/ready')
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.PHARMACIST, UserRole.PHARMACY_ADMIN)
  @ApiOperation({ summary: 'Mark PREPARING prescription as READY for patient pickup booking' })
  @ApiOkResponse({ type: PrescriptionDetailDto })
  ready(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<PrescriptionDetailDto> {
    return this.prescriptionsService.markReady(actor, id);
  }

  @Post(':id/approve-controlled')
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.PHARMACIST, UserRole.PHARMACY_ADMIN)
  @ApiOperation({
    summary: 'Record second-pharmacist approval for prescriptions containing controlled drugs',
  })
  @ApiOkResponse({ type: PrescriptionDetailDto })
  approveControlled(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<PrescriptionDetailDto> {
    return this.prescriptionsService.approveControlled(actor, id);
  }

  @Post(':id/dispense')
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.PHARMACIST, UserRole.PHARMACY_ADMIN)
  @ApiOperation({ summary: 'Dispense a READY prescription and deduct reserved batch stock' })
  @ApiOkResponse({ type: PrescriptionDetailDto })
  dispense(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<PrescriptionDetailDto> {
    return this.prescriptionsService.dispense(actor, id);
  }
}
