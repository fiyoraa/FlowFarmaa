import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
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
import {
  CancelPickupBookingDto,
  CreatePickupBookingDto,
  CreatePickupCounterDto,
  CreatePickupSlotDto,
  ListPickupBookingsQueryDto,
  ListPickupSlotsQueryDto,
  PaginatedPickupBookingsResponseDto,
  PickupBookingDto,
  PickupCounterDto,
  PickupSlotDto,
  UpdatePickupCounterDto,
  UpdatePickupSlotDto,
} from './dto/pickup.dto';
import { PickupService } from './pickup.service';

@ApiTags('Pickup')
@ApiBearerAuth('access-token')
@Controller('pickup')
export class PickupController {
  constructor(private readonly pickupService: PickupService) {}

  @Get('counters')
  @Roles(UserRole.PATIENT, UserRole.PHARMACIST, UserRole.PHARMACY_ADMIN)
  @ApiOperation({ summary: 'List active pharmacy pickup counters' })
  @ApiOkResponse({ type: [PickupCounterDto] })
  listCounters(
    @CurrentUser() actor: AuthenticatedUser,
    @Query('pharmacyId') pharmacyId?: string,
  ): Promise<PickupCounterDto[]> {
    return this.pickupService.listCounters(actor, pharmacyId);
  }

  @Post('counters')
  @Roles(UserRole.PHARMACY_ADMIN)
  @ApiOperation({ summary: 'Create a pickup counter in the admin pharmacy depot' })
  @ApiCreatedResponse({ type: PickupCounterDto })
  createCounter(
    @CurrentUser() actor: AuthenticatedUser,
    @Body() dto: CreatePickupCounterDto,
  ): Promise<PickupCounterDto> {
    return this.pickupService.createCounter(actor, dto);
  }

  @Patch('counters/:id')
  @Roles(UserRole.PHARMACY_ADMIN)
  @ApiOperation({ summary: 'Update a pickup counter' })
  @ApiOkResponse({ type: PickupCounterDto })
  updateCounter(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdatePickupCounterDto,
  ): Promise<PickupCounterDto> {
    return this.pickupService.updateCounter(actor, id, dto);
  }

  @Get('slots')
  @Roles(UserRole.PATIENT, UserRole.PHARMACIST, UserRole.PHARMACY_ADMIN)
  @ApiOperation({
    summary: 'List pickup slots with optional pharmacy, date, and availability filters',
  })
  @ApiOkResponse({ type: [PickupSlotDto] })
  listSlots(
    @CurrentUser() actor: AuthenticatedUser,
    @Query() query: ListPickupSlotsQueryDto,
  ): Promise<PickupSlotDto[]> {
    return this.pickupService.listSlots(actor, query);
  }

  @Post('slots')
  @Roles(UserRole.PHARMACY_ADMIN)
  @ApiOperation({ summary: 'Create a pickup slot for a counter' })
  @ApiCreatedResponse({ type: PickupSlotDto })
  createSlot(
    @CurrentUser() actor: AuthenticatedUser,
    @Body() dto: CreatePickupSlotDto,
  ): Promise<PickupSlotDto> {
    return this.pickupService.createSlot(actor, dto);
  }

  @Patch('slots/:id')
  @Roles(UserRole.PHARMACY_ADMIN)
  @ApiOperation({ summary: 'Update pickup slot capacity or active status' })
  @ApiOkResponse({ type: PickupSlotDto })
  updateSlot(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdatePickupSlotDto,
  ): Promise<PickupSlotDto> {
    return this.pickupService.updateSlot(actor, id, dto);
  }

  @Get('bookings')
  @Roles(UserRole.PATIENT, UserRole.PHARMACIST, UserRole.PHARMACY_ADMIN)
  @ApiOperation({ summary: 'List pickup bookings scoped to patient or pharmacy' })
  @ApiOkResponse({ type: PaginatedPickupBookingsResponseDto })
  listBookings(
    @CurrentUser() actor: AuthenticatedUser,
    @Query() query: ListPickupBookingsQueryDto,
  ): Promise<PaginatedPickupBookingsResponseDto> {
    return this.pickupService.listBookings(actor, query);
  }

  @Post('bookings')
  @Roles(UserRole.PATIENT)
  @ApiOperation({ summary: 'Book a pickup slot for a READY prescription (PATIENT only)' })
  @ApiCreatedResponse({ type: PickupBookingDto })
  createBooking(
    @CurrentUser() actor: AuthenticatedUser,
    @Body() dto: CreatePickupBookingDto,
  ): Promise<PickupBookingDto> {
    return this.pickupService.createBooking(actor, dto);
  }

  @Post('bookings/:id/cancel')
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.PATIENT)
  @ApiOperation({ summary: 'Cancel a CONFIRMED pickup booking before the cutoff window' })
  @ApiOkResponse({ type: PickupBookingDto })
  cancelBooking(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: CancelPickupBookingDto,
  ): Promise<PickupBookingDto> {
    return this.pickupService.cancelBooking(actor, id, dto);
  }

  @Post('bookings/:id/check-in')
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.PHARMACIST, UserRole.PHARMACY_ADMIN)
  @ApiOperation({ summary: 'Check in a patient arriving for pickup' })
  @ApiOkResponse({ type: PickupBookingDto })
  checkInBooking(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<PickupBookingDto> {
    return this.pickupService.checkInBooking(actor, id);
  }

  @Post('bookings/:id/complete')
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.PHARMACIST, UserRole.PHARMACY_ADMIN)
  @ApiOperation({ summary: 'Mark a checked-in pickup booking as COMPLETED' })
  @ApiOkResponse({ type: PickupBookingDto })
  completeBooking(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<PickupBookingDto> {
    return this.pickupService.completeBooking(actor, id);
  }
}
