/**
 * One enum to label map for the whole app.
 *
 * No component renders a raw enum value. Components import the label and the
 * badge family from here so that "Needs attention" is Danger everywhere and
 * "Ready for pickup" is Ok everywhere. See docs/design-system.md section 7.
 */

import type {
  AllergySeverity,
  BatchStatus,
  DrugForm,
  InteractionSeverity,
  LedgerMovementType,
  NotificationType,
  PickupBookingStatus,
  PrescriptionStatus,
  ReservationStatus,
  StorageLocationType,
  UserRole,
} from '../api/types';

export type BadgeFamily = 'ok' | 'warn' | 'danger' | 'neutral';

export interface EnumLabel {
  label: string;
  family: BadgeFamily;
}

export const PRESCRIPTION_STATUS: Record<PrescriptionStatus, EnumLabel> = {
  SUBMITTED: { label: 'Submitted', family: 'neutral' },
  VERIFIED: { label: 'Verified', family: 'neutral' },
  PREPARING: { label: 'Preparing', family: 'neutral' },
  READY: { label: 'Ready for pickup', family: 'ok' },
  DISPENSED: { label: 'Dispensed', family: 'neutral' },
  NEEDS_ATTENTION: { label: 'Needs attention', family: 'danger' },
  REJECTED: { label: 'Rejected', family: 'danger' },
  CANCELLED: { label: 'Cancelled', family: 'neutral' },
  EXPIRED: { label: 'Expired', family: 'neutral' },
};

export const BATCH_STATUS: Record<BatchStatus, EnumLabel> = {
  AVAILABLE: { label: 'Available', family: 'ok' },
  QUARANTINED: { label: 'Quarantined', family: 'danger' },
  EXPIRED: { label: 'Expired', family: 'neutral' },
  DEPLETED: { label: 'Depleted', family: 'neutral' },
};

export const PICKUP_BOOKING_STATUS: Record<PickupBookingStatus, EnumLabel> = {
  CONFIRMED: { label: 'Confirmed', family: 'neutral' },
  CHECKED_IN: { label: 'Checked in', family: 'neutral' },
  COMPLETED: { label: 'Completed', family: 'neutral' },
  CANCELLED: { label: 'Cancelled', family: 'neutral' },
  NO_SHOW: { label: 'No show', family: 'warn' },
};

export const ALLERGY_SEVERITY: Record<AllergySeverity, EnumLabel> = {
  MILD: { label: 'Mild', family: 'neutral' },
  MODERATE: { label: 'Moderate', family: 'warn' },
  SEVERE: { label: 'Severe', family: 'danger' },
};

export const INTERACTION_SEVERITY: Record<InteractionSeverity, EnumLabel> = {
  MINOR: { label: 'Minor', family: 'neutral' },
  MODERATE: { label: 'Moderate', family: 'warn' },
  MAJOR: { label: 'Major', family: 'danger' },
};

/** The severity word alone, for a sentence that already names the check. */
export function SEVERITY_LABEL(severity: AllergySeverity | InteractionSeverity): string {
  if (severity === 'MILD' || severity === 'SEVERE') return ALLERGY_SEVERITY[severity].label;
  if (severity === 'MINOR' || severity === 'MAJOR') return INTERACTION_SEVERITY[severity].label;
  return 'Moderate';
}

export const LEDGER_MOVEMENT: Record<LedgerMovementType, EnumLabel> = {
  RECEIVE: { label: 'Received', family: 'neutral' },
  RESERVE: { label: 'Reserved', family: 'neutral' },
  RELEASE: { label: 'Released', family: 'neutral' },
  DISPENSE: { label: 'Dispensed', family: 'neutral' },
  ADJUST: { label: 'Adjusted', family: 'neutral' },
  DISCARD: { label: 'Discarded', family: 'neutral' },
};

export const RESERVATION_STATUS: Record<ReservationStatus, EnumLabel> = {
  ACTIVE: { label: 'Active', family: 'neutral' },
  DISPENSED: { label: 'Dispensed', family: 'neutral' },
  RELEASED: { label: 'Released', family: 'neutral' },
};

export const EXCURSION_STATUS: Record<'ACTIVE' | 'RESOLVED', EnumLabel> = {
  ACTIVE: { label: 'Active', family: 'danger' },
  RESOLVED: { label: 'Resolved', family: 'neutral' },
};

export const STOCK_ALERT_SEVERITY: Record<'STOCK_OUT' | 'LOW_STOCK', EnumLabel> = {
  STOCK_OUT: { label: 'Stock out', family: 'danger' },
  LOW_STOCK: { label: 'Low stock', family: 'warn' },
};

export const EXCURSION_ACTION: Record<'DISCARD' | 'RELEASE', EnumLabel> = {
  DISCARD: { label: 'Discard', family: 'neutral' },
  RELEASE: { label: 'Release', family: 'neutral' },
};

export const USER_ROLE: Record<UserRole, string> = {
  DOCTOR: 'Doctor',
  PHARMACIST: 'Pharmacist',
  PHARMACY_ADMIN: 'Pharmacy admin',
  PATIENT: 'Patient',
};

export const DRUG_FORM: Record<DrugForm, string> = {
  TABLET: 'Tablet',
  CAPSULE: 'Capsule',
  SYRUP: 'Syrup',
  INJECTION: 'Injection',
  VIAL_PEN: 'Vial pen',
  INHALER: 'Inhaler',
  TOPICAL: 'Topical',
};

export const STORAGE_LOCATION_TYPE: Record<StorageLocationType, string> = {
  AMBIENT_SHELF: 'Shelf',
  REFRIGERATOR: 'Refrigerator',
  CONTROLLED_VAULT: 'Controlled vault',
};

export const NOTIFICATION_TYPE: Record<NotificationType, string> = {
  LOW_STOCK: 'Low stock',
  NEAR_EXPIRY: 'Near expiry',
  BATCH_EXPIRED: 'Batch expired',
  PRESCRIPTION_READY: 'Prescription ready',
  PRESCRIPTION_NEEDS_ATTENTION: 'Prescription needs attention',
  COLD_CHAIN_EXCURSION: 'Cold chain excursion',
  PICKUP_AT_RISK: 'Pickup at risk',
  SYSTEM: 'System',
};

/** "1 drug" / "2 drugs". Counts are never hedged. */
export function plural(count: number, singular: string, pluralForm = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : pluralForm}`;
}

/** "No excursions" / "1 excursion" / "3 excursions". */
export function pluralOrNone(count: number, singular: string, pluralForm = `${singular}s`): string {
  return count === 0 ? `No ${pluralForm}` : plural(count, singular, pluralForm);
}

/**
 * The next thing this patient should do, in one sentence. Keyed by status so the
 * same prescription always explains itself the same way and the pickup screen,
 * the notification and the pharmacy queue never disagree.
 */
export function patientNextStep(status: PrescriptionStatus): string {
  switch (status) {
    case 'SUBMITTED':
      return 'The pharmacy is checking this prescription. Nothing is needed from you yet.';
    case 'VERIFIED':
      return 'The pharmacy has checked and reserved your medication. It is being prepared now.';
    case 'PREPARING':
      return 'Your medication is being prepared. You can choose a pickup time once it is ready.';
    case 'READY':
      return 'Your prescription is ready. Choose a pickup time.';
    case 'DISPENSED':
      return 'This prescription was collected. Keep the medicine as your pharmacist explained.';
    case 'NEEDS_ATTENTION':
      return 'The pharmacy is resolving a stock issue for this prescription. You do not need to call.';
    case 'REJECTED':
      return 'The pharmacy could not fill this prescription. Contact your doctor for a new one.';
    case 'CANCELLED':
      return 'This prescription was cancelled. Contact your doctor if you still need the medication.';
    case 'EXPIRED':
      return 'This prescription expired before it was collected. Contact your doctor for a new one.';
  }
}

/** The five prescription stages, in workflow order, for stage headers. */
export const PRESCRIPTION_STAGES = [
  'SUBMITTED',
  'VERIFIED',
  'PREPARING',
  'READY',
] as const;

export type PrescriptionStage = (typeof PRESCRIPTION_STAGES)[number];
