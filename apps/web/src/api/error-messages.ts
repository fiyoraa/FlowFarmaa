const ERROR_MESSAGE_MAP: Record<string, string> = {
  // Auth & Access Control
  UNAUTHORIZED: 'Your session has expired. Please sign in again.',
  INVALID_TOKEN: 'Your session token is no longer valid. Please sign in again.',
  TOKEN_EXPIRED: 'Your session has expired. Please sign in again.',
  INVALID_CREDENTIALS: 'Incorrect email or password. Please check your credentials and try again.',
  ROLE_FORBIDDEN: 'Your account role does not have permission to perform this action.',
  CROSS_PHARMACY_FORBIDDEN: 'This record belongs to another pharmacy depot and cannot be accessed.',
  RESOURCE_ACCESS_DENIED: 'You do not have permission to view or modify this record.',
  RATE_LIMIT_EXCEEDED:
    'Too many requests were sent in a short time. Please wait a moment and try again.',
  VALIDATION_ERROR:
    'Some entered details are invalid. Please review the form fields and try again.',
  BAD_REQUEST: 'The request could not be processed. Please verify the values you entered.',
  FORBIDDEN: 'You do not have permission to perform this action.',
  NOT_FOUND: 'The requested record could not be found.',
  CONFLICT: 'This action conflicts with the current state of the record.',
  SERVICE_UNAVAILABLE: 'The service is temporarily unavailable. Please try again shortly.',
  INTERNAL_SERVER_ERROR: 'An unexpected server error occurred. Please try again.',

  // Registration & Directory
  PATIENT_NOT_FOUND: 'No matching patient record was found for that medical record number.',
  PATIENT_DOB_MISMATCH: 'The date of birth does not match the patient medical record.',
  PATIENT_ALREADY_REGISTERED: 'An account is already linked to this medical record number.',
  EMAIL_ALREADY_EXISTS: 'An account with this email address already exists.',
  USER_ALREADY_EXISTS: 'An account with this email address already exists.',
  DRUG_NOT_FOUND: 'The selected medication could not be found in the formulary.',
  DRUG_SKU_EXISTS: 'A medication with this SKU already exists in the formulary.',
  PHARMACY_NOT_FOUND: 'The selected pharmacy depot could not be found.',
  PHARMACY_CONTEXT_REQUIRED: 'Your staff account is not linked to a pharmacy depot.',

  // Inventory & Stock
  INSUFFICIENT_STOCK:
    'There is not enough eligible stock (with required remaining shelf life) to fulfill this prescription.',
  COLD_CHAIN_STORAGE_REQUIRED:
    'Temperature-sensitive medications must be placed in an active refrigerator compartment.',
  STORAGE_LOCATION_NOT_FOUND: 'The selected storage location does not exist in this depot.',
  BATCH_NOT_FOUND: 'The selected inventory batch could not be found.',
  BATCH_ALREADY_EXISTS:
    'A batch with this batch number already exists for that drug in your depot.',
  BATCH_HAS_ACTIVE_RESERVATIONS:
    'This batch still has active prescription reservations and cannot be discarded yet.',
  BATCH_ALREADY_EMPTY: 'This batch already has zero stock on hand.',
  INVALID_EXPIRY_DATE:
    'Batch expiry date must be in the future and later than the manufactured date.',
  INVALID_BATCH_STATUS: 'Stock cannot be received into an expired or quarantined batch.',
  NEGATIVE_STOCK_NOT_ALLOWED: 'Stock adjustment would push available or on-hand stock below zero.',
  STOCK_INVARIANT_VIOLATION:
    'Inventory balances prevented this change to preserve ledger accuracy.',

  // Prescriptions & Safety
  PRESCRIPTION_NOT_FOUND: 'The prescription could not be found.',
  INVALID_TRANSITION:
    'This prescription or batch cannot move to that status from its current state. Refresh and try again.',
  ALLERGY_CONFLICT:
    'A patient allergy conflict was detected. Provide a clinical override reason to proceed with verification.',
  INTERACTION_BLOCKED:
    'A major drug-drug interaction was detected. Provide a clinical override reason to proceed with verification.',
  CONTROLLED_DRUG_APPROVAL_REQUIRED:
    'This prescription contains a controlled medication and requires approval from a second pharmacist before dispensing.',
  SAME_APPROVER_NOT_ALLOWED:
    'The verifying pharmacist cannot act as the second approver for controlled drugs. Another pharmacist must approve.',
  CONTROLLED_DRUG_LIMIT_EXCEEDED:
    'The prescribed quantity exceeds the permitted maximum for this controlled medication.',
  PRESCRIPTION_EXPIRED:
    'This prescription has passed its validity window and can no longer be processed.',

  // Pickup Booking
  PRESCRIPTION_NOT_READY: 'Pickup slots can only be booked once your prescription is marked Ready.',
  SLOT_NOT_FOUND: 'The selected pickup slot is no longer available.',
  SLOT_FULL: 'That pickup slot just reached full capacity. Please choose another time window.',
  ACTIVE_BOOKING_EXISTS: 'This prescription already has an active pickup booking.',
  CANCEL_CUTOFF_PASSED:
    'The cancellation cutoff window has passed (within 30 minutes of the slot start time).',
  SLOT_AT_RISK: 'This pickup booking is flagged at risk while pharmacy stock is reviewed.',

  // Cold-Chain & Notifications
  REFRIGERATOR_NOT_FOUND: 'The selected refrigerator unit could not be found.',
  REFRIGERATOR_ALREADY_EXISTS: 'A refrigerator with that code already exists.',
  NOTIFICATION_NOT_FOUND: 'The selected notification could not be found.',
  INVALID_SENSOR_KEY: 'The refrigerator sensor API key is missing or invalid.',
  EXCURSION_NOT_FOUND: 'The cold-chain excursion incident could not be found.',
  BATCH_NOT_IN_EXCURSION: 'That batch was not part of the selected cold-chain excursion.',
  BATCH_ALREADY_RESOLVED: 'That batch has already been resolved for this excursion.',
};

const RAW_CODE_TOKEN_REGEX = /\b[A-Z]{2,}(?:_[A-Z0-9]+)+\b/;

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly rawMessage: string;
  readonly friendlyMessage: string;

  constructor(params: { status: number; code: string; rawMessage: string }) {
    const friendly = mapApiErrorCodeToMessage(params.code, params.rawMessage);
    super(friendly);
    this.name = 'ApiError';
    this.status = params.status;
    this.code = params.code;
    this.rawMessage = params.rawMessage;
    this.friendlyMessage = friendly;
  }
}

export function mapApiErrorCodeToMessage(code: string, rawMessage?: string): string {
  const mapped = ERROR_MESSAGE_MAP[code];
  if (mapped) {
    return mapped;
  }

  if (rawMessage && rawMessage.trim().length > 0 && !RAW_CODE_TOKEN_REGEX.test(rawMessage)) {
    return rawMessage.trim();
  }

  return 'We could not complete your request. Please check your details and try again.';
}

export function getFriendlyErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    return error.friendlyMessage;
  }
  if (error instanceof Error) {
    if (error.message.includes('Failed to fetch') || error.message.includes('NetworkError')) {
      return 'Unable to reach the pharmacy server. Check your connection and confirm the API is running.';
    }
    if (!RAW_CODE_TOKEN_REGEX.test(error.message) && error.message.trim().length > 0) {
      return error.message;
    }
  }
  return 'Something went wrong while communicating with the server. Please try again.';
}
