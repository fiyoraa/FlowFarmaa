import { ConflictException } from '@nestjs/common';
import type { PickupBookingStatus, PrescriptionStatus } from '@prisma/client';
import { describe, expect, it } from 'vitest';
import { ErrorCodes } from '../src/common/error-codes';
import {
  assertBookingTransition,
  canTransitionBooking,
} from '../src/pickup/pickup-booking-state-machine';
import {
  assertPrescriptionTransition,
  canTransitionPrescription,
} from '../src/prescriptions/prescription-state-machine';

describe('PrescriptionStateMachine', () => {
  const validPairs: Array<[PrescriptionStatus, PrescriptionStatus]> = [
    ['SUBMITTED', 'VERIFIED'],
    ['SUBMITTED', 'REJECTED'],
    ['SUBMITTED', 'CANCELLED'],
    ['SUBMITTED', 'EXPIRED'],
    ['VERIFIED', 'PREPARING'],
    ['VERIFIED', 'NEEDS_ATTENTION'],
    ['VERIFIED', 'CANCELLED'],
    ['VERIFIED', 'EXPIRED'],
    ['PREPARING', 'READY'],
    ['PREPARING', 'NEEDS_ATTENTION'],
    ['PREPARING', 'CANCELLED'],
    ['PREPARING', 'EXPIRED'],
    ['READY', 'DISPENSED'],
    ['READY', 'NEEDS_ATTENTION'],
    ['READY', 'CANCELLED'],
    ['READY', 'EXPIRED'],
    ['NEEDS_ATTENTION', 'VERIFIED'],
    ['NEEDS_ATTENTION', 'CANCELLED'],
    ['NEEDS_ATTENTION', 'EXPIRED'],
  ];

  const invalidPairs: Array<[PrescriptionStatus, PrescriptionStatus]> = [
    ['SUBMITTED', 'PREPARING'],
    ['SUBMITTED', 'READY'],
    ['SUBMITTED', 'DISPENSED'],
    ['VERIFIED', 'DISPENSED'],
    ['PREPARING', 'VERIFIED'],
    ['READY', 'PREPARING'],
    ['DISPENSED', 'CANCELLED'],
    ['DISPENSED', 'NEEDS_ATTENTION'],
    ['REJECTED', 'VERIFIED'],
    ['CANCELLED', 'SUBMITTED'],
    ['EXPIRED', 'VERIFIED'],
  ];

  it.each(validPairs)('allows %s -> %s', (from, to) => {
    expect(canTransitionPrescription(from, to)).toBe(true);
    expect(() => assertPrescriptionTransition(from, to)).not.toThrow();
  });

  it.each(invalidPairs)('rejects %s -> %s with INVALID_TRANSITION', (from, to) => {
    expect(canTransitionPrescription(from, to)).toBe(false);
    try {
      assertPrescriptionTransition(from, to);
      throw new Error('Expected assertPrescriptionTransition to throw');
    } catch (error) {
      expect(error).toBeInstanceOf(ConflictException);
      const body = (error as ConflictException).getResponse() as { code: string };
      expect(body.code).toBe(ErrorCodes.INVALID_TRANSITION);
    }
  });
});

describe('PickupBookingStateMachine', () => {
  const validPairs: Array<[PickupBookingStatus, PickupBookingStatus]> = [
    ['CONFIRMED', 'CHECKED_IN'],
    ['CONFIRMED', 'CANCELLED'],
    ['CONFIRMED', 'NO_SHOW'],
    ['CHECKED_IN', 'COMPLETED'],
  ];

  const invalidPairs: Array<[PickupBookingStatus, PickupBookingStatus]> = [
    ['CONFIRMED', 'COMPLETED'],
    ['CHECKED_IN', 'CANCELLED'],
    ['CHECKED_IN', 'NO_SHOW'],
    ['COMPLETED', 'CANCELLED'],
    ['CANCELLED', 'CONFIRMED'],
    ['NO_SHOW', 'CHECKED_IN'],
  ];

  it.each(validPairs)('allows %s -> %s', (from, to) => {
    expect(canTransitionBooking(from, to)).toBe(true);
    expect(() => assertBookingTransition(from, to)).not.toThrow();
  });

  it.each(invalidPairs)('rejects %s -> %s with INVALID_TRANSITION', (from, to) => {
    expect(canTransitionBooking(from, to)).toBe(false);
    try {
      assertBookingTransition(from, to);
      throw new Error('Expected assertBookingTransition to throw');
    } catch (error) {
      expect(error).toBeInstanceOf(ConflictException);
      const body = (error as ConflictException).getResponse() as { code: string };
      expect(body.code).toBe(ErrorCodes.INVALID_TRANSITION);
    }
  });
});
