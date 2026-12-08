import { apiRequest } from './client';
import type {
  AdminDashboardAnalytics,
  AuthTokensResponse,
  Batch,
  BatchStatus,
  CreateRefrigeratorResponse,
  Drug,
  DrugForm,
  DrugStockOverviewItem,
  ExcursionEvent,
  LedgerMovementType,
  NotificationItem,
  NotificationType,
  PaginatedNotificationsResponse,
  PaginatedResponse,
  PatientSummary,
  PharmacySummary,
  PickupBooking,
  PickupBookingStatus,
  PickupCounter,
  PickupSlot,
  PrescriptionDetail,
  PrescriptionStatus,
  RefrigeratorSummary,
  SafetyCheckResponse,
  StockLedgerEntry,
  StorageLocationSummary,
  TemperatureLog,
  UserProfile,
  VerificationResult,
} from './types';

export const authApi = {
  login: (payload: { email: string; password: string }) =>
    apiRequest<AuthTokensResponse>('/auth/login', {
      method: 'POST',
      body: payload,
      skipAuth: true,
    }),

  registerPatient: (payload: {
    email: string;
    password: string;
    medicalRecordNumber: string;
    dateOfBirth: string;
  }) =>
    apiRequest<AuthTokensResponse>('/auth/register', {
      method: 'POST',
      body: payload,
      skipAuth: true,
    }),

  logout: (refreshToken?: string) =>
    apiRequest<{ success: boolean }>('/auth/logout', {
      method: 'POST',
      body: refreshToken ? { refreshToken } : {},
    }),

  getMe: () => apiRequest<UserProfile>('/auth/me'),
};

export const pharmaciesApi = {
  list: () => apiRequest<PharmacySummary[]>('/pharmacies'),
};

export const patientsApi = {
  list: (query?: { search?: string; page?: number; limit?: number }) =>
    apiRequest<PaginatedResponse<PatientSummary>>('/patients', { query }),
  getById: (id: string) => apiRequest<PatientSummary>(`/patients/${id}`),
};

export const drugsApi = {
  list: (query?: {
    search?: string;
    isControlled?: boolean;
    requiresColdChain?: boolean;
    includeInactive?: boolean;
    page?: number;
    limit?: number;
  }) => apiRequest<PaginatedResponse<Drug>>('/drugs', { query }),

  create: (payload: {
    sku: string;
    genericName: string;
    form: DrugForm;
    strength: string;
    unit?: string;
    drugClass: string;
    isControlled?: boolean;
    maxControlledQuantity?: number | null;
    requiresColdChain?: boolean;
    reorderLevel?: number;
    unitPrice?: number;
  }) => apiRequest<Drug>('/drugs', { method: 'POST', body: payload }),

  update: (
    id: string,
    payload: Partial<{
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
      unitPrice: number;
    }>,
  ) => apiRequest<Drug>(`/drugs/${id}`, { method: 'PATCH', body: payload }),

  deactivate: (id: string) => apiRequest<Drug>(`/drugs/${id}`, { method: 'DELETE' }),
};

export const inventoryApi = {
  getOverview: (query?: {
    search?: string;
    lowStockOnly?: boolean;
    requiresColdChain?: boolean;
    page?: number;
    limit?: number;
  }) => apiRequest<PaginatedResponse<DrugStockOverviewItem>>('/inventory/overview', { query }),

  listStorageLocations: () => apiRequest<StorageLocationSummary[]>('/inventory/storage-locations'),

  listBatches: (query?: {
    drugId?: string;
    status?: BatchStatus;
    expiringWithinDays?: number;
    page?: number;
    limit?: number;
  }) => apiRequest<PaginatedResponse<Batch>>('/inventory/batches', { query }),

  createBatch: (payload: {
    drugId: string;
    storageLocationId: string;
    refrigeratorId?: string | null;
    batchNumber: string;
    manufacturedDate?: string;
    expiryDate: string;
    initialQuantity: number;
    receiveReason?: string;
  }) => apiRequest<Batch>('/inventory/batches', { method: 'POST', body: payload }),

  receiveStock: (batchId: string, payload: { quantity: number; reason: string }) =>
    apiRequest<Batch>(`/inventory/batches/${batchId}/receive`, {
      method: 'POST',
      body: payload,
    }),

  adjustStock: (batchId: string, payload: { delta: number; reason: string }) =>
    apiRequest<Batch>(`/inventory/batches/${batchId}/adjust`, {
      method: 'POST',
      body: payload,
    }),

  discardBatch: (batchId: string, payload: { reason: string }) =>
    apiRequest<Batch>(`/inventory/batches/${batchId}/discard`, {
      method: 'POST',
      body: payload,
    }),

  listLedger: (query?: {
    batchId?: string;
    drugId?: string;
    movementType?: LedgerMovementType;
    prescriptionId?: string;
    from?: string;
    to?: string;
    page?: number;
    limit?: number;
  }) => apiRequest<PaginatedResponse<StockLedgerEntry>>('/inventory/ledger', { query }),
};

export const prescriptionsApi = {
  create: (payload: {
    pharmacyId: string;
    patientId: string;
    isCompounded?: boolean;
    clinicalNotes?: string;
    items: Array<{
      drugId: string;
      dose: string;
      frequency: string;
      quantity: number;
      instructions: string;
    }>;
  }) => apiRequest<PrescriptionDetail>('/prescriptions', { method: 'POST', body: payload }),

  list: (query?: {
    status?: PrescriptionStatus;
    isCompounded?: boolean;
    page?: number;
    limit?: number;
  }) => apiRequest<PaginatedResponse<PrescriptionDetail>>('/prescriptions', { query }),

  getById: (id: string) => apiRequest<PrescriptionDetail>(`/prescriptions/${id}`),

  getSafetyCheck: (id: string) =>
    apiRequest<SafetyCheckResponse>(`/prescriptions/${id}/safety-check`),

  verify: (id: string, payload: { overrideReason?: string } = {}) =>
    apiRequest<VerificationResult>(`/prescriptions/${id}/verify`, {
      method: 'POST',
      body: payload,
    }),

  reject: (id: string, payload: { reason: string }) =>
    apiRequest<PrescriptionDetail>(`/prescriptions/${id}/reject`, {
      method: 'POST',
      body: payload,
    }),

  cancel: (id: string, payload: { reason?: string } = {}) =>
    apiRequest<PrescriptionDetail>(`/prescriptions/${id}/cancel`, {
      method: 'POST',
      body: payload,
    }),

  prepare: (id: string) =>
    apiRequest<PrescriptionDetail>(`/prescriptions/${id}/prepare`, { method: 'POST' }),

  ready: (id: string) =>
    apiRequest<PrescriptionDetail>(`/prescriptions/${id}/ready`, { method: 'POST' }),

  approveControlled: (id: string) =>
    apiRequest<PrescriptionDetail>(`/prescriptions/${id}/approve-controlled`, { method: 'POST' }),

  dispense: (id: string) =>
    apiRequest<PrescriptionDetail>(`/prescriptions/${id}/dispense`, { method: 'POST' }),
};

export const pickupApi = {
  listCounters: (pharmacyId?: string) =>
    apiRequest<PickupCounter[]>('/pickup/counters', { query: { pharmacyId } }),

  createCounter: (payload: { code: string; name: string }) =>
    apiRequest<PickupCounter>('/pickup/counters', { method: 'POST', body: payload }),

  updateCounter: (id: string, payload: { name?: string; isActive?: boolean }) =>
    apiRequest<PickupCounter>(`/pickup/counters/${id}`, { method: 'PATCH', body: payload }),

  listSlots: (query?: {
    pharmacyId?: string;
    counterId?: string;
    date?: string;
    availableOnly?: boolean;
  }) => apiRequest<PickupSlot[]>('/pickup/slots', { query }),

  createSlot: (payload: {
    counterId: string;
    slotDate: string;
    startTime: string;
    endTime: string;
    capacity: number;
  }) => apiRequest<PickupSlot>('/pickup/slots', { method: 'POST', body: payload }),

  updateSlot: (id: string, payload: { capacity?: number; isActive?: boolean }) =>
    apiRequest<PickupSlot>(`/pickup/slots/${id}`, { method: 'PATCH', body: payload }),

  listBookings: (query?: { status?: PickupBookingStatus; page?: number; limit?: number }) =>
    apiRequest<PaginatedResponse<PickupBooking>>('/pickup/bookings', { query }),

  createBooking: (payload: { prescriptionId: string; slotId: string }) =>
    apiRequest<PickupBooking>('/pickup/bookings', { method: 'POST', body: payload }),

  cancelBooking: (id: string, payload: { reason?: string } = {}) =>
    apiRequest<PickupBooking>(`/pickup/bookings/${id}/cancel`, {
      method: 'POST',
      body: payload,
    }),

  checkInBooking: (id: string) =>
    apiRequest<PickupBooking>(`/pickup/bookings/${id}/check-in`, { method: 'POST' }),

  completeBooking: (id: string) =>
    apiRequest<PickupBooking>(`/pickup/bookings/${id}/complete`, { method: 'POST' }),
};

export const coldChainApi = {
  listRefrigerators: () => apiRequest<RefrigeratorSummary[]>('/cold-chain/refrigerators'),

  createRefrigerator: (payload: {
    code: string;
    name: string;
    minTempCelsius?: number;
    maxTempCelsius?: number;
    maxExcursionMinutes?: number;
  }) =>
    apiRequest<CreateRefrigeratorResponse>('/cold-chain/refrigerators', {
      method: 'POST',
      body: payload,
    }),

  listReadings: (
    refrigeratorId: string,
    query?: { from?: string; to?: string; outOfRangeOnly?: boolean; limit?: number },
  ) =>
    apiRequest<TemperatureLog[]>(`/cold-chain/refrigerators/${refrigeratorId}/readings`, { query }),

  listExcursions: (query?: {
    status?: 'ACTIVE' | 'RESOLVED';
    refrigeratorId?: string;
    page?: number;
    limit?: number;
  }) => apiRequest<PaginatedResponse<ExcursionEvent>>('/cold-chain/excursions', { query }),

  getExcursion: (id: string) => apiRequest<ExcursionEvent>(`/cold-chain/excursions/${id}`),

  resolveExcursionBatch: (
    excursionId: string,
    batchId: string,
    payload: { action: 'DISCARD' | 'RELEASE'; reason: string },
  ) =>
    apiRequest<ExcursionEvent>(`/cold-chain/excursions/${excursionId}/batches/${batchId}/resolve`, {
      method: 'POST',
      body: payload,
    }),
};

export const notificationsApi = {
  list: (query?: { isRead?: boolean; type?: NotificationType; page?: number; limit?: number }) =>
    apiRequest<PaginatedNotificationsResponse>('/notifications', { query }),

  markAsRead: (id: string) =>
    apiRequest<NotificationItem>(`/notifications/${id}/read`, { method: 'PATCH' }),

  markAsUnread: (id: string) =>
    apiRequest<NotificationItem>(`/notifications/${id}/unread`, { method: 'PATCH' }),

  markAllAsRead: () =>
    apiRequest<{ updatedCount: number }>('/notifications/read-all', { method: 'POST' }),
};

export const analyticsApi = {
  getDashboard: (query?: { days?: number; refrigeratorId?: string }) =>
    apiRequest<AdminDashboardAnalytics>('/analytics/dashboard', { query }),
};
