import { ConflictException } from '@nestjs/common';
import { PickupBookingStatus } from '@prisma/client';
import { ErrorCodes } from '../common/error-codes';

export const PICKUP_BOOKING_TRANSITIONS: Record<
  PickupBookingStatus,
  readonly PickupBookingStatus[]
> = {
  CONFIRMED: ['CHECKED_IN', 'CANCELLED', 'NO_SHOW'],
  CHECKED_IN: ['COMPLETED'],
  COMPLETED: [],
  CANCELLED: [],
  NO_SHOW: [],
};

export function canTransitionBooking(from: PickupBookingStatus, to: PickupBookingStatus): boolean {
  return PICKUP_BOOKING_TRANSITIONS[from].includes(to);
}

export function assertBookingTransition(from: PickupBookingStatus, to: PickupBookingStatus): void {
  if (!canTransitionBooking(from, to)) {
    throw new ConflictException({
      code: ErrorCodes.INVALID_TRANSITION,
      message: `Cannot transition pickup booking from ${from} to ${to}`,
    });
  }
}
