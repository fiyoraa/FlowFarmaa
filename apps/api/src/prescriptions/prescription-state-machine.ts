import { ConflictException } from '@nestjs/common';
import { PrescriptionStatus } from '@prisma/client';
import { ErrorCodes } from '../common/error-codes';

export const PRESCRIPTION_TRANSITIONS: Record<PrescriptionStatus, readonly PrescriptionStatus[]> = {
  SUBMITTED: ['VERIFIED', 'REJECTED', 'CANCELLED', 'EXPIRED'],
  VERIFIED: ['PREPARING', 'NEEDS_ATTENTION', 'CANCELLED', 'EXPIRED'],
  PREPARING: ['READY', 'NEEDS_ATTENTION', 'CANCELLED', 'EXPIRED'],
  READY: ['DISPENSED', 'NEEDS_ATTENTION', 'CANCELLED', 'EXPIRED'],
  NEEDS_ATTENTION: ['VERIFIED', 'CANCELLED', 'EXPIRED'],
  DISPENSED: [],
  REJECTED: [],
  CANCELLED: [],
  EXPIRED: [],
};

export function canTransitionPrescription(
  from: PrescriptionStatus,
  to: PrescriptionStatus,
): boolean {
  return PRESCRIPTION_TRANSITIONS[from].includes(to);
}

export function assertPrescriptionTransition(
  from: PrescriptionStatus,
  to: PrescriptionStatus,
): void {
  if (!canTransitionPrescription(from, to)) {
    throw new ConflictException({
      code: ErrorCodes.INVALID_TRANSITION,
      message: `Cannot transition prescription from ${from} to ${to}`,
    });
  }
}
