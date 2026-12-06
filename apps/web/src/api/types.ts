export type UserRole = 'PATIENT' | 'DOCTOR' | 'PHARMACIST' | 'PHARMACY_ADMIN';

export type AllergySeverity = 'MILD' | 'MODERATE' | 'SEVERE';
export type InteractionSeverity = 'MINOR' | 'MODERATE' | 'MAJOR';
export type DrugForm =
  'TABLET' | 'CAPSULE' | 'SYRUP' | 'INJECTION' | 'VIAL_PEN' | 'INHALER' | 'TOPICAL';

export type StorageLocationType = 'AMBIENT_SHELF' | 'REFRIGERATOR' | 'CONTROLLED_VAULT';
export type BatchStatus = 'AVAILABLE' | 'QUARANTINED' | 'EXPIRED' | 'DEPLETED';
export type LedgerMovementType =
  'RECEIVE' | 'RESERVE' | 'RELEASE' | 'DISPENSE' | 'ADJUST' | 'DISCARD';

export type PrescriptionStatus =
  | 'SUBMITTED'
  | 'VERIFIED'
  | 'PREPARING'
  | 'READY'
  | 'DISPENSED'
  | 'REJECTED'
  | 'CANCELLED'
  | 'EXPIRED'
  | 'NEEDS_ATTENTION';

export type ReservationStatus = 'ACTIVE' | 'DISPENSED' | 'RELEASED';
export type PickupBookingStatus =
  'CONFIRMED' | 'CHECKED_IN' | 'COMPLETED' | 'CANCELLED' | 'NO_SHOW';

export type NotificationType =
  | 'LOW_STOCK'
  | 'NEAR_EXPIRY'
  | 'BATCH_EXPIRED'
  | 'PRESCRIPTION_READY'
  | 'PRESCRIPTION_NEEDS_ATTENTION'
  | 'COLD_CHAIN_EXCURSION'
  | 'PICKUP_AT_RISK'
  | 'SYSTEM';

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface PaginatedResponse<T> {
  items: T[];
  meta: PaginationMeta;
}

export interface UserProfile {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  pharmacyId: string | null;
  patientId: string | null;
  medicalRecordNumber: string | null;
  licenseNumber: string | null;
}

export interface AuthTokensResponse {
  user: UserProfile;
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

export interface PharmacySummary {
  id: string;
  code: string;
  name: string;
  hospitalName: string;
  location: string;
  isActive: boolean;
}

export interface PatientAllergy {
  id: string;
  allergen: string;
  drugId: string | null;
  severity: AllergySeverity;
  reactionNote: string | null;
}

export interface PatientSummary {
  id: string;
  medicalRecordNumber: string;
  fullName: string;
  dateOfBirth: string;
  phone: string | null;
  allergies: PatientAllergy[];
}

export interface Drug {
  id: string;
  sku: string;
  genericName: string;
  form: DrugForm;
  strength: string;
  unit: string;
  drugClass: string;
  isControlled: boolean;
  maxControlledQuantity: number | null;
  requiresColdChain: boolean;
  reorderLevel: number;
  unitPrice: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface StorageLocationSummary {
  id: string;
  code: string;
  name: string;
  locationType: StorageLocationType;
  refrigeratorId: string | null;
  refrigeratorCode: string | null;
}

export interface Batch {
  id: string;
  pharmacyId: string;
  drugId: string;
  drugSku: string;
  drugName: string;
  storageLocationId: string;
  storageLocationCode: string;
  refrigeratorId: string | null;
  batchNumber: string;
  manufacturedDate: string | null;
  expiryDate: string;
  quantityOnHand: number;
  quantityReserved: number;
  availableQuantity: number;
  status: BatchStatus;
  createdAt: string;
  updatedAt: string;
}

export interface StockLedgerEntry {
  id: string;
  batchId: string;
  batchNumber: string;
  drugId: string;
  drugName: string;
  pharmacyId: string;
  movementType: LedgerMovementType;
  quantity: number;
  onHandDelta: number;
  reservedDelta: number;
  balanceOnHandAfter: number;
  balanceReservedAfter: number;
  performedByUserId: string | null;
  prescriptionId: string | null;
  reservationId: string | null;
  excursionEventId: string | null;
  reason: string;
  createdAt: string;
}

export interface DrugStockOverviewItem {
  drugId: string;
  sku: string;
  genericName: string;
  form: DrugForm;
  strength: string;
  unit: string;
  requiresColdChain: boolean;
  isControlled: boolean;
  reorderLevel: number;
  totalOnHand: number;
  totalReserved: number;
  totalAvailable: number;
  isLowStock: boolean;
  activeBatchCount: number;
  earliestExpiryDate: string | null;
}

export interface ReservationAllocation {
  id: string;
  batchId: string;
  batchNumber?: string | null;
  quantity: number;
  status: ReservationStatus;
}

export interface PrescriptionItemSummary {
  id: string;
  drugId: string;
  drugSku?: string | null;
  drugName?: string | null;
  drugStrength?: string | null;
  isControlled?: boolean;
  dose: string;
  frequency: string;
  quantity: number;
  instructions: string;
  reservations?: ReservationAllocation[];
}

export interface PrescriptionStatusHistory {
  id: string;
  fromStatus: PrescriptionStatus | null;
  toStatus: PrescriptionStatus;
  changedByUserId: string | null;
  reason: string | null;
  changedAt: string;
}

export interface ServiceTimeSummary {
  targetMinutes: number;
  waitingMinutes: number | null;
  withinTarget: boolean | null;
}

export interface PrescriptionDetail {
  id: string;
  prescriptionNumber: string;
  pharmacyId: string;
  patientId: string;
  patientName?: string | null;
  patientMrn?: string | null;
  doctorId: string;
  status: PrescriptionStatus;
  isCompounded: boolean;
  clinicalNotes?: string | null;
  rejectionReason?: string | null;
  safetyOverrideReason?: string | null;
  verifiedById?: string | null;
  controlledApprovedById?: string | null;
  dispensedById?: string | null;
  submittedAt: string;
  verifiedAt?: string | null;
  preparingAt?: string | null;
  readyAt?: string | null;
  dispensedAt?: string | null;
  expiresAt: string;
  serviceTime?: ServiceTimeSummary;
  items: PrescriptionItemSummary[];
  statusHistory?: PrescriptionStatusHistory[];
}

export interface AllergyConflictWarning {
  drugId: string;
  drugName: string;
  allergen: string;
  severity: AllergySeverity;
  reactionNote: string | null;
}

export interface DrugInteractionWarning {
  drugAId: string;
  drugAName: string;
  drugBId: string;
  drugBName: string;
  severity: InteractionSeverity;
  note: string;
}

export interface ItemStockCheck {
  drugId: string;
  drugName: string;
  requestedQuantity: number;
  eligibleAvailableQuantity: number;
  hasSufficientStock: boolean;
}

export interface SafetyCheckResponse {
  prescriptionId: string;
  allergyConflicts: AllergyConflictWarning[];
  interactions: DrugInteractionWarning[];
  requiresOverride: boolean;
  hasControlledDrugs: boolean;
  stockChecks: ItemStockCheck[];
}

export interface VerificationResult {
  prescription: PrescriptionDetail;
  warnings: DrugInteractionWarning[];
  overrideApplied: boolean;
}

export interface PickupCounter {
  id: string;
  pharmacyId: string;
  code: string;
  name: string;
  isActive: boolean;
}

export interface PickupSlot {
  id: string;
  counterId: string;
  counterCode: string;
  counterName: string;
  pharmacyId: string;
  slotDate: string;
  startTime: string;
  endTime: string;
  capacity: number;
  booked: number;
  remainingCapacity: number;
  isActive: boolean;
}

export interface PickupBooking {
  id: string;
  bookingCode: string;
  prescriptionId: string;
  prescriptionNumber: string;
  slotId: string;
  counterCode: string;
  counterName: string;
  slotStartTime: string;
  slotEndTime: string;
  patientId: string;
  status: PickupBookingStatus;
  isAtRisk: boolean;
  atRiskReason: string | null;
  checkedInAt: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  createdAt: string;
}

export interface RefrigeratorSummary {
  id: string;
  pharmacyId: string;
  storageLocationId: string;
  code: string;
  name: string;
  minTempCelsius: number;
  maxTempCelsius: number;
  maxExcursionMinutes: number;
  isActive: boolean;
  activeBatchCount: number;
  quarantinedBatchCount: number;
  activeExcursionId: string | null;
  createdAt: string;
}

export interface CreateRefrigeratorResponse {
  refrigerator: RefrigeratorSummary;
  rawSensorApiKey: string;
}

export interface TemperatureLog {
  id: string;
  refrigeratorId: string;
  pharmacyId: string;
  temperatureCelsius: number;
  minSafeCelsius: number;
  maxSafeCelsius: number;
  isOutOfRange: boolean;
  recordedAt: string;
  ingestedAt: string;
}

export interface ExcursionBatchResolution {
  batchId: string;
  action: 'DISCARD' | 'RELEASE';
  reason: string;
  resolvedByUserId: string;
  resolvedAt: string;
}

export interface ExcursionEvent {
  id: string;
  refrigeratorId: string;
  refrigeratorCode: string | null;
  pharmacyId: string;
  status: 'ACTIVE' | 'RESOLVED';
  startedAt: string;
  detectedAt: string;
  resolvedAt: string | null;
  peakTemperatureCelsius: number;
  minTemperatureCelsius: number;
  thresholdMinCelsius: number;
  thresholdMaxCelsius: number;
  quarantinedBatchIds: string[];
  reallocatedReservationCount: number;
  needsAttentionPrescriptionIds: string[];
  resolutions: ExcursionBatchResolution[];
}

export interface NotificationItem {
  id: string;
  userId: string | null;
  pharmacyId: string | null;
  targetRole: UserRole | null;
  type: NotificationType;
  title: string;
  message: string;
  relatedEntityType: string | null;
  relatedEntityId: string | null;
  isRead: boolean;
  readAt: string | null;
  createdAt: string;
}

export interface PaginatedNotificationsResponse extends PaginatedResponse<NotificationItem> {
  unreadCount: number;
}

export interface DailyWaitingTimePoint {
  date: string;
  nonCompoundedAvg: number | null;
  nonCompoundedP90: number | null;
  compoundedAvg: number | null;
  compoundedP90: number | null;
  dispensedCount: number;
}

export interface AdminDashboardAnalytics {
  pharmacyId: string;
  pharmacyName: string;
  days: number;
  waitingTime: {
    nonCompoundedTargetMinutes: number;
    compoundedTargetMinutes: number;
    overallAvgMinutes: number | null;
    overallP90Minutes: number | null;
    daily: DailyWaitingTimePoint[];
  };
  prescriptionsByStatus: Array<{
    status: PrescriptionStatus;
    count: number;
  }>;
  topDispensedDrugs: Array<{
    drugId: string;
    sku: string;
    genericName: string;
    totalUnitsDispensed: number;
    dispenseMovementCount: number;
  }>;
  stockAlerts: Array<{
    drugId: string;
    sku: string;
    genericName: string;
    reorderLevel: number;
    availableQuantity: number;
    severity: 'STOCK_OUT' | 'LOW_STOCK';
  }>;
  nearExpiry: {
    totalEstimatedValueAtRisk: number;
    batches: Array<{
      batchId: string;
      batchNumber: string;
      drugId: string;
      drugName: string;
      expiryDate: string;
      daysUntilExpiry: number;
      quantityOnHand: number;
      unitPrice: number;
      estimatedValueAtRisk: number;
      status: BatchStatus;
    }>;
  };
  pickupMetrics: {
    totalCapacity: number;
    totalBooked: number;
    utilizationPercent: number;
    completedCount: number;
    noShowCount: number;
    cancelledCount: number;
    activeCount: number;
    noShowRatePercent: number;
  };
  controlledDrugSummary: {
    totalControlledPrescriptionsDispensed: number;
    movementsByType: Array<{
      movementType: LedgerMovementType;
      totalQuantity: number;
      entryCount: number;
    }>;
  };
  coldChainTimeline: {
    refrigeratorId: string | null;
    refrigeratorCode: string | null;
    refrigeratorName: string | null;
    minSafeCelsius: number;
    maxSafeCelsius: number;
    points: Array<{
      bucketTime: string;
      avgCelsius: number;
      minCelsius: number;
      maxCelsius: number;
      readingCount: number;
      hasOutOfRange: boolean;
    }>;
    excursions: Array<{
      id: string;
      status: 'ACTIVE' | 'RESOLVED';
      startedAt: string;
      resolvedAt: string | null;
      peakTemperatureCelsius: number;
      minTemperatureCelsius: number;
    }>;
  };
}
