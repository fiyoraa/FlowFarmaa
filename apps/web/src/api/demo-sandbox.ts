import { DEMO_ACCOUNT_PRESETS } from '../pages/auth/demo-accounts';
import { ApiError } from './error-messages';
import type {
  AdminDashboardAnalytics,
  AuthTokensResponse,
  Batch,
  Drug,
  ExcursionEvent,
  NotificationItem,
  PatientSummary,
  PharmacySummary,
  PickupBooking,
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
} from './types';

interface SandboxState {
  currentUserId: string | null;
  pharmacies: PharmacySummary[];
  users: Array<UserProfile & { email: string }>;
  patients: PatientSummary[];
  drugs: Drug[];
  storageLocations: StorageLocationSummary[];
  refrigerators: RefrigeratorSummary[];
  batches: Batch[];
  stockLedgers: StockLedgerEntry[];
  prescriptions: PrescriptionDetail[];
  pickupCounters: PickupCounter[];
  pickupSlots: PickupSlot[];
  pickupBookings: PickupBooking[];
  readings: TemperatureLog[];
  excursions: ExcursionEvent[];
  notifications: NotificationItem[];
}

const SANDBOX_STORAGE_KEY = 'flowfarmaa_gh_pages_sandbox_v1';

function buildInitialSandboxState(): SandboxState {
  const now = new Date();
  const isoDay = (offsetDays: number) =>
    new Date(now.getTime() + offsetDays * 86_400_000).toISOString();
  const isoHour = (offsetHours: number) =>
    new Date(now.getTime() + offsetHours * 3_600_000).toISOString();

  const depotAId = '00000000-0000-4000-8001-000000000001';
  const depotBId = '00000000-0000-4000-8001-000000000002';

  const pharmacies: PharmacySummary[] = [
    {
      id: depotAId,
      code: 'DEPOT-A',
      name: 'Main Outpatient Pharmacy',
      hospitalName: 'RS Pendidikan Nusantara (Fictional)',
      location: 'Outpatient Pavilion, Ground Floor',
      isActive: true,
    },
    {
      id: depotBId,
      code: 'DEPOT-B',
      name: 'East Wing Specialty Pharmacy',
      hospitalName: 'RS Pendidikan Nusantara (Fictional)',
      location: 'East Wing Clinic, 2nd Floor',
      isActive: true,
    },
  ];

  const users: Array<UserProfile & { email: string }> = DEMO_ACCOUNT_PRESETS.map((preset, idx) => ({
    id: `00000000-0000-4000-8002-00000000000${idx + 1}`,
    email: preset.email,
    fullName: preset.name,
    role: preset.role,
    pharmacyId: preset.scope.includes('Depot B')
      ? depotBId
      : preset.role === 'PHARMACIST' || preset.role === 'PHARMACY_ADMIN'
        ? depotAId
        : null,
    patientId:
      preset.email === 'patient.budi@flowfarmaa.test'
        ? '00000000-0000-4000-8003-000000000001'
        : preset.email === 'patient.nadia@flowfarmaa.test'
          ? '00000000-0000-4000-8003-000000000002'
          : null,
    medicalRecordNumber: preset.scope.startsWith('MRN-') ? preset.scope : null,
    licenseNumber: preset.role === 'PATIENT' ? null : `SIPA-FICT-00${idx + 1}`,
  }));

  const amoxId = '00000000-0000-4000-8004-000000000001';
  const metId = '00000000-0000-4000-8004-000000000002';
  const codeineId = '00000000-0000-4000-8004-000000000003';
  const insulinId = '00000000-0000-4000-8004-000000000004';
  const biologicId = '00000000-0000-4000-8004-000000000005';

  const patients: PatientSummary[] = [
    {
      id: '00000000-0000-4000-8003-000000000001',
      medicalRecordNumber: 'MRN-2026-0001',
      fullName: 'Budi Santoso',
      dateOfBirth: '1986-04-12T00:00:00.000Z',
      phone: '+62-812-0000-0001',
      allergies: [
        {
          id: 'al-1',
          allergen: 'Penicillin',
          drugId: amoxId,
          severity: 'SEVERE',
          reactionNote: 'Generalized rash on prior exposure',
        },
      ],
    },
    {
      id: '00000000-0000-4000-8003-000000000002',
      medicalRecordNumber: 'MRN-2026-0002',
      fullName: 'Nadia Rahman',
      dateOfBirth: '1993-09-21T00:00:00.000Z',
      phone: '+62-812-0000-0002',
      allergies: [],
    },
    {
      id: '00000000-0000-4000-8003-000000000003',
      medicalRecordNumber: 'MRN-2026-0003',
      fullName: 'Citra Anggraini',
      dateOfBirth: '1991-01-15T00:00:00.000Z',
      phone: '+62-812-0000-0003',
      allergies: [],
    },
  ];

  const drugs: Drug[] = [
    {
      id: amoxId,
      sku: 'FF-STD-001',
      genericName: 'Amoxicillina-F',
      form: 'CAPSULE',
      strength: '500 mg',
      unit: 'capsule',
      drugClass: 'ANTIBIOTIC',
      isControlled: false,
      maxControlledQuantity: null,
      requiresColdChain: false,
      reorderLevel: 30,
      unitPrice: '3500.00',
      isActive: true,
      createdAt: isoDay(-30),
      updatedAt: isoDay(-1),
    },
    {
      id: metId,
      sku: 'FF-STD-013',
      genericName: 'Metformina-F',
      form: 'TABLET',
      strength: '500 mg',
      unit: 'tablet',
      drugClass: 'ANTIDIABETIC',
      isControlled: false,
      maxControlledQuantity: null,
      requiresColdChain: false,
      reorderLevel: 40,
      unitPrice: '1800.00',
      isActive: true,
      createdAt: isoDay(-30),
      updatedAt: isoDay(-1),
    },
    {
      id: codeineId,
      sku: 'FF-CTRL-001',
      genericName: 'Codeina-F',
      form: 'TABLET',
      strength: '30 mg',
      unit: 'tablet',
      drugClass: 'OPIOID_ANALGESIC',
      isControlled: true,
      maxControlledQuantity: 10,
      requiresColdChain: false,
      reorderLevel: 15,
      unitPrice: '12500.00',
      isActive: true,
      createdAt: isoDay(-30),
      updatedAt: isoDay(-1),
    },
    {
      id: insulinId,
      sku: 'FF-COLD-001',
      genericName: 'Insulin Glargina-F',
      form: 'VIAL_PEN',
      strength: '100 IU/mL',
      unit: 'pen',
      drugClass: 'INSULIN',
      isControlled: false,
      maxControlledQuantity: null,
      requiresColdChain: true,
      reorderLevel: 15,
      unitPrice: '135000.00',
      isActive: true,
      createdAt: isoDay(-30),
      updatedAt: isoDay(-1),
    },
    {
      id: biologicId,
      sku: 'FF-COLD-003',
      genericName: 'Adalimumab-F (Biologic)',
      form: 'INJECTION',
      strength: '40 mg/0.8 mL',
      unit: 'syringe',
      drugClass: 'BIOLOGIC_TNF',
      isControlled: false,
      maxControlledQuantity: null,
      requiresColdChain: true,
      reorderLevel: 8,
      unitPrice: '980000.00',
      isActive: true,
      createdAt: isoDay(-30),
      updatedAt: isoDay(-1),
    },
  ];

  const fridgeA1Id = '00000000-0000-4000-8005-000000000001';
  const fridgeA2Id = '00000000-0000-4000-8005-000000000002';
  const locShelfId = '00000000-0000-4000-8006-000000000001';
  const locVaultId = '00000000-0000-4000-8006-000000000002';
  const locF1Id = '00000000-0000-4000-8006-000000000003';
  const locF2Id = '00000000-0000-4000-8006-000000000004';

  const storageLocations: StorageLocationSummary[] = [
    {
      id: locShelfId,
      code: 'SHELF-A1',
      name: 'Depot A Ambient Shelf 1',
      locationType: 'AMBIENT_SHELF',
      refrigeratorId: null,
      refrigeratorCode: null,
    },
    {
      id: locVaultId,
      code: 'VAULT-A1',
      name: 'Depot A Controlled Vault',
      locationType: 'CONTROLLED_VAULT',
      refrigeratorId: null,
      refrigeratorCode: null,
    },
    {
      id: locF1Id,
      code: 'FRIDGE-A1',
      name: 'Depot A Main Cold-Chain Unit',
      locationType: 'REFRIGERATOR',
      refrigeratorId: fridgeA1Id,
      refrigeratorCode: 'FRIDGE-A1',
    },
    {
      id: locF2Id,
      code: 'FRIDGE-A2',
      name: 'Depot A Backup Cold-Chain Unit',
      locationType: 'REFRIGERATOR',
      refrigeratorId: fridgeA2Id,
      refrigeratorCode: 'FRIDGE-A2',
    },
  ];

  const refrigerators: RefrigeratorSummary[] = [
    {
      id: fridgeA1Id,
      pharmacyId: depotAId,
      storageLocationId: locF1Id,
      code: 'FRIDGE-A1',
      name: 'Depot A Main Insulin & Biologics Fridge',
      minTempCelsius: 2,
      maxTempCelsius: 8,
      maxExcursionMinutes: 30,
      isActive: true,
      activeBatchCount: 2,
      quarantinedBatchCount: 0,
      activeExcursionId: null,
      createdAt: isoDay(-30),
    },
    {
      id: fridgeA2Id,
      pharmacyId: depotAId,
      storageLocationId: locF2Id,
      code: 'FRIDGE-A2',
      name: 'Depot A Backup Insulin Fridge',
      minTempCelsius: 2,
      maxTempCelsius: 8,
      maxExcursionMinutes: 30,
      isActive: true,
      activeBatchCount: 1,
      quarantinedBatchCount: 0,
      activeExcursionId: null,
      createdAt: isoDay(-30),
    },
  ];

  const bAmoxId = '00000000-0000-4000-8007-000000000001';
  const bMetId = '00000000-0000-4000-8007-000000000002';
  const bCodeineId = '00000000-0000-4000-8007-000000000003';
  const bIns1Id = '00000000-0000-4000-8007-000000000004';
  const bIns2Id = '00000000-0000-4000-8007-000000000005';
  const bBioId = '00000000-0000-4000-8007-000000000006';

  const batches: Batch[] = [
    {
      id: bAmoxId,
      pharmacyId: depotAId,
      drugId: amoxId,
      drugSku: 'FF-STD-001',
      drugName: 'Amoxicillina-F',
      storageLocationId: locShelfId,
      storageLocationCode: 'SHELF-A1',
      refrigeratorId: null,
      batchNumber: 'AMX-2026-A1',
      manufacturedDate: isoDay(-60),
      expiryDate: isoDay(150),
      quantityOnHand: 90,
      quantityReserved: 0,
      availableQuantity: 90,
      status: 'AVAILABLE',
      createdAt: isoDay(-30),
      updatedAt: isoDay(-1),
    },
    {
      id: bMetId,
      pharmacyId: depotAId,
      drugId: metId,
      drugSku: 'FF-STD-013',
      drugName: 'Metformina-F',
      storageLocationId: locShelfId,
      storageLocationCode: 'SHELF-A1',
      refrigeratorId: null,
      batchNumber: 'MET-2026-A1',
      manufacturedDate: isoDay(-60),
      expiryDate: isoDay(45),
      quantityOnHand: 80,
      quantityReserved: 10,
      availableQuantity: 70,
      status: 'AVAILABLE',
      createdAt: isoDay(-30),
      updatedAt: isoDay(-1),
    },
    {
      id: bCodeineId,
      pharmacyId: depotAId,
      drugId: codeineId,
      drugSku: 'FF-CTRL-001',
      drugName: 'Codeina-F',
      storageLocationId: locVaultId,
      storageLocationCode: 'VAULT-A1',
      refrigeratorId: null,
      batchNumber: 'COD-2026-A1',
      manufacturedDate: isoDay(-60),
      expiryDate: isoDay(210),
      quantityOnHand: 25,
      quantityReserved: 0,
      availableQuantity: 25,
      status: 'AVAILABLE',
      createdAt: isoDay(-30),
      updatedAt: isoDay(-1),
    },
    {
      id: bIns1Id,
      pharmacyId: depotAId,
      drugId: insulinId,
      drugSku: 'FF-COLD-001',
      drugName: 'Insulin Glargina-F',
      storageLocationId: locF1Id,
      storageLocationCode: 'FRIDGE-A1',
      refrigeratorId: fridgeA1Id,
      batchNumber: 'INS-2026-A1',
      manufacturedDate: isoDay(-40),
      expiryDate: isoDay(120),
      quantityOnHand: 25,
      quantityReserved: 4,
      availableQuantity: 21,
      status: 'AVAILABLE',
      createdAt: isoDay(-20),
      updatedAt: isoDay(-1),
    },
    {
      id: bIns2Id,
      pharmacyId: depotAId,
      drugId: insulinId,
      drugSku: 'FF-COLD-001',
      drugName: 'Insulin Glargina-F',
      storageLocationId: locF2Id,
      storageLocationCode: 'FRIDGE-A2',
      refrigeratorId: fridgeA2Id,
      batchNumber: 'INS-2026-A2',
      manufacturedDate: isoDay(-20),
      expiryDate: isoDay(240),
      quantityOnHand: 30,
      quantityReserved: 0,
      availableQuantity: 30,
      status: 'AVAILABLE',
      createdAt: isoDay(-10),
      updatedAt: isoDay(-1),
    },
    {
      id: bBioId,
      pharmacyId: depotAId,
      drugId: biologicId,
      drugSku: 'FF-COLD-003',
      drugName: 'Adalimumab-F (Biologic)',
      storageLocationId: locF1Id,
      storageLocationCode: 'FRIDGE-A1',
      refrigeratorId: fridgeA1Id,
      batchNumber: 'BIO-2026-A1',
      manufacturedDate: isoDay(-30),
      expiryDate: isoDay(50),
      quantityOnHand: 6,
      quantityReserved: 2,
      availableQuantity: 4,
      status: 'AVAILABLE',
      createdAt: isoDay(-20),
      updatedAt: isoDay(-1),
    },
  ];

  const stockLedgers: StockLedgerEntry[] = [
    {
      id: 'led-1',
      batchId: bMetId,
      batchNumber: 'MET-2026-A1',
      drugId: metId,
      drugName: 'Metformina-F',
      pharmacyId: depotAId,
      movementType: 'DISPENSE',
      quantity: 20,
      onHandDelta: -20,
      reservedDelta: -20,
      balanceOnHandAfter: 80,
      balanceReservedAfter: 10,
      performedByUserId: users[1]!.id,
      prescriptionId: 'rx-dispensed-1',
      reservationId: 'res-hist-1',
      excursionEventId: null,
      reason: 'Dispensed outpatient prescription RX-2026-0098',
      createdAt: isoHour(-5),
    },
    {
      id: 'led-2',
      batchId: bIns1Id,
      batchNumber: 'INS-2026-A1',
      drugId: insulinId,
      drugName: 'Insulin Glargina-F',
      pharmacyId: depotAId,
      movementType: 'DISPENSE',
      quantity: 8,
      onHandDelta: -8,
      reservedDelta: -8,
      balanceOnHandAfter: 25,
      balanceReservedAfter: 4,
      performedByUserId: users[1]!.id,
      prescriptionId: 'rx-dispensed-2',
      reservationId: 'res-hist-2',
      excursionEventId: null,
      reason: 'Dispensed cold-chain insulin RX-2026-0099',
      createdAt: isoHour(-3),
    },
  ];

  const prescriptions: PrescriptionDetail[] = [
    {
      id: 'rx-submitted-1',
      prescriptionNumber: 'RX-2026-0101',
      pharmacyId: depotAId,
      patientId: patients[0]!.id,
      patientName: 'Budi Santoso',
      patientMrn: 'MRN-2026-0001',
      doctorId: users[0]!.id,
      status: 'SUBMITTED',
      isCompounded: false,
      clinicalNotes: 'Check penicillin allergy override before verification.',
      submittedAt: isoHour(-0.2),
      expiresAt: isoDay(3),
      serviceTime: { targetMinutes: 30, waitingMinutes: null, withinTarget: null },
      items: [
        {
          id: 'rxi-sub-1',
          drugId: amoxId,
          drugSku: 'FF-STD-001',
          drugName: 'Amoxicillina-F',
          drugStrength: '500 mg',
          isControlled: false,
          dose: '500 mg',
          frequency: '3x daily',
          quantity: 15,
          instructions: 'Take after meals for 5 days',
          reservations: [],
        },
      ],
      statusHistory: [
        {
          id: 'h-1',
          fromStatus: null,
          toStatus: 'SUBMITTED',
          changedByUserId: users[0]!.id,
          reason: 'E-prescription submitted',
          changedAt: isoHour(-0.2),
        },
      ],
    },
    {
      id: 'rx-cold-verified',
      prescriptionNumber: 'RX-2026-0102',
      pharmacyId: depotAId,
      patientId: patients[1]!.id,
      patientName: 'Nadia Rahman',
      patientMrn: 'MRN-2026-0002',
      doctorId: users[0]!.id,
      status: 'VERIFIED',
      isCompounded: false,
      verifiedById: users[1]!.id,
      submittedAt: isoHour(-1),
      verifiedAt: isoHour(-0.8),
      expiresAt: isoDay(3),
      serviceTime: { targetMinutes: 30, waitingMinutes: null, withinTarget: null },
      items: [
        {
          id: 'rxi-cold-ins',
          drugId: insulinId,
          drugSku: 'FF-COLD-001',
          drugName: 'Insulin Glargina-F',
          drugStrength: '100 IU/mL',
          isControlled: false,
          dose: '10 IU',
          frequency: '1x nocte',
          quantity: 4,
          instructions: 'Store in refrigerator 2-8C',
          reservations: [
            {
              id: 'res-ins-1',
              batchId: bIns1Id,
              batchNumber: 'INS-2026-A1',
              quantity: 4,
              status: 'ACTIVE',
            },
          ],
        },
      ],
      statusHistory: [],
    },
    {
      id: 'rx-cold-ready',
      prescriptionNumber: 'RX-2026-0103',
      pharmacyId: depotAId,
      patientId: patients[0]!.id,
      patientName: 'Budi Santoso',
      patientMrn: 'MRN-2026-0001',
      doctorId: users[0]!.id,
      status: 'READY',
      isCompounded: false,
      verifiedById: users[1]!.id,
      submittedAt: isoHour(-1.5),
      verifiedAt: isoHour(-1.3),
      preparingAt: isoHour(-1.2),
      readyAt: isoHour(-1.0),
      expiresAt: isoDay(3),
      serviceTime: { targetMinutes: 30, waitingMinutes: null, withinTarget: null },
      items: [
        {
          id: 'rxi-cold-bio',
          drugId: biologicId,
          drugSku: 'FF-COLD-003',
          drugName: 'Adalimumab-F (Biologic)',
          drugStrength: '40 mg/0.8 mL',
          isControlled: false,
          dose: '40 mg',
          frequency: 'Every 2 weeks',
          quantity: 2,
          instructions: 'Keep refrigerated until administration',
          reservations: [
            {
              id: 'res-bio-1',
              batchId: bBioId,
              batchNumber: 'BIO-2026-A1',
              quantity: 2,
              status: 'ACTIVE',
            },
          ],
        },
      ],
      statusHistory: [],
    },
    {
      id: 'rx-dispensed-1',
      prescriptionNumber: 'RX-2026-0098',
      pharmacyId: depotAId,
      patientId: patients[0]!.id,
      patientName: 'Budi Santoso',
      patientMrn: 'MRN-2026-0001',
      doctorId: users[0]!.id,
      status: 'DISPENSED',
      isCompounded: false,
      verifiedById: users[1]!.id,
      dispensedById: users[1]!.id,
      submittedAt: new Date(now.getTime() - 24 * 60_000 - 3 * 3_600_000).toISOString(),
      verifiedAt: new Date(now.getTime() - 18 * 60_000 - 3 * 3_600_000).toISOString(),
      preparingAt: new Date(now.getTime() - 12 * 60_000 - 3 * 3_600_000).toISOString(),
      readyAt: new Date(now.getTime() - 6 * 60_000 - 3 * 3_600_000).toISOString(),
      dispensedAt: isoHour(-3),
      expiresAt: isoDay(3),
      serviceTime: { targetMinutes: 30, waitingMinutes: 24, withinTarget: true },
      items: [
        {
          id: 'rxi-disp-1',
          drugId: metId,
          drugSku: 'FF-STD-013',
          drugName: 'Metformina-F',
          drugStrength: '500 mg',
          isControlled: false,
          dose: '500 mg',
          frequency: '2x daily',
          quantity: 20,
          instructions: 'Take with breakfast and dinner',
          reservations: [
            {
              id: 'res-hist-1',
              batchId: bMetId,
              batchNumber: 'MET-2026-A1',
              quantity: 20,
              status: 'DISPENSED',
            },
          ],
        },
      ],
      statusHistory: [],
    },
  ];

  const ctr1Id = '00000000-0000-4000-8008-000000000001';
  const pickupCounters: PickupCounter[] = [
    {
      id: ctr1Id,
      pharmacyId: depotAId,
      code: 'CTR-A1',
      name: 'Outpatient Fast-Track 1',
      isActive: true,
    },
  ];

  const slotDate = isoDay(1).slice(0, 10);
  const pickupSlots: PickupSlot[] = [
    {
      id: 'slot-1',
      counterId: ctr1Id,
      counterCode: 'CTR-A1',
      counterName: 'Outpatient Fast-Track 1',
      pharmacyId: depotAId,
      slotDate,
      startTime: `${slotDate}T09:00:00.000Z`,
      endTime: `${slotDate}T10:00:00.000Z`,
      capacity: 10,
      booked: 3,
      remainingCapacity: 7,
      isActive: true,
    },
    {
      id: 'slot-2',
      counterId: ctr1Id,
      counterCode: 'CTR-A1',
      counterName: 'Outpatient Fast-Track 1',
      pharmacyId: depotAId,
      slotDate,
      startTime: `${slotDate}T10:00:00.000Z`,
      endTime: `${slotDate}T11:00:00.000Z`,
      capacity: 10,
      booked: 1,
      remainingCapacity: 9,
      isActive: true,
    },
  ];

  const pickupBookings: PickupBooking[] = [
    {
      id: 'bk-sample-ready',
      bookingCode: 'BK-2026-0103',
      prescriptionId: 'rx-cold-ready',
      prescriptionNumber: 'RX-2026-0103',
      slotId: 'slot-1',
      counterCode: 'CTR-A1',
      counterName: 'Outpatient Fast-Track 1',
      slotStartTime: pickupSlots[0]!.startTime,
      slotEndTime: pickupSlots[0]!.endTime,
      patientId: patients[0]!.id,
      status: 'CONFIRMED',
      isAtRisk: false,
      atRiskReason: null,
      checkedInAt: null,
      completedAt: null,
      cancelledAt: null,
      cancelReason: null,
      createdAt: isoHour(-0.5),
    },
  ];

  // Six hours of readings for FRIDGE-A1, every 15 minutes, quietly in range.
  // FRIDGE-A2 drifts out of range in the last hour so the cold-chain screen has
  // a real trace to draw before anyone presses the simulation control.
  const a1Temps = [4.1, 4.0, 4.2, 4.4, 4.3, 4.6, 4.8, 4.7, 4.5, 4.6, 4.8, 5.0, 5.1, 4.9, 4.7, 4.6, 4.7, 4.8, 4.6, 4.5, 4.4, 4.5, 4.6, 4.4];
  const a2Temps = [3.9, 4.1, 4.0, 4.3, 4.5, 4.4, 4.6, 4.8, 5.0, 5.2, 5.6, 6.1, 6.6, 7.1, 7.4, 7.8, 8.2, 8.7, 9.1, 8.9, 9.2, 9.4, 9.1, 8.8];
  const readings: TemperatureLog[] = [];
  const pushSeries = (fridgeId: string, min: number, max: number, temps: number[], prefix: string) => {
    temps.forEach((temperatureCelsius, index) => {
      const hoursAgo = (temps.length - 1 - index) * 0.25;
      readings.push({
        id: `${prefix}-${index}`,
        refrigeratorId: fridgeId,
        pharmacyId: depotAId,
        temperatureCelsius,
        minSafeCelsius: min,
        maxSafeCelsius: max,
        isOutOfRange: temperatureCelsius < min || temperatureCelsius > max,
        recordedAt: isoHour(-hoursAgo),
        ingestedAt: isoHour(-hoursAgo),
      });
    });
  };
  pushSeries(fridgeA1Id, 2, 8, a1Temps, 'tlog-a1');
  pushSeries(fridgeA2Id, 2, 8, a2Temps, 'tlog-a2');
  // Newest first, which every reader of this list assumes.
  readings.sort((a, b) => b.recordedAt.localeCompare(a.recordedAt));

  const notifications: NotificationItem[] = [
    {
      id: 'notif-init-1',
      userId: users[5]!.id,
      pharmacyId: depotAId,
      targetRole: 'PHARMACY_ADMIN',
      type: 'LOW_STOCK',
      title: 'Adalimumab-F (Biologic) below reorder level',
      message: 'FRIDGE-A1 currently holds 4 available units against reorder threshold 8.',
      relatedEntityType: 'Drug',
      relatedEntityId: biologicId,
      isRead: false,
      readAt: null,
      createdAt: isoHour(-2),
    },
  ];

  return {
    currentUserId: null,
    pharmacies,
    users,
    patients,
    drugs,
    storageLocations,
    refrigerators,
    batches,
    stockLedgers,
    prescriptions,
    pickupCounters,
    pickupSlots,
    pickupBookings,
    readings,
    excursions: [],
    notifications,
  };
}

function loadSandboxState(): SandboxState {
  try {
    const raw = window.sessionStorage.getItem(SANDBOX_STORAGE_KEY);
    if (raw) {
      return JSON.parse(raw) as SandboxState;
    }
  } catch {
    // Fallback cleanly
  }
  const initial = buildInitialSandboxState();
  saveSandboxState(initial);
  return initial;
}

function saveSandboxState(state: SandboxState): void {
  try {
    window.sessionStorage.setItem(SANDBOX_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore restricted storage
  }
}

export function resetSandboxState(): void {
  const initial = buildInitialSandboxState();
  saveSandboxState(initial);
}

export function triggerSandboxFridgeExcursion(): {
  excursionId: string;
  reallocatedCount: number;
  needsAttentionCount: number;
} {
  const state = loadSandboxState();
  const fridgeA1 = state.refrigerators.find((r) => r.code === 'FRIDGE-A1');
  if (!fridgeA1) {
    return { excursionId: '', reallocatedCount: 0, needsAttentionCount: 0 };
  }

  const now = new Date();
  const excId = `exc-sandbox-${now.getTime()}`;

  // Stream out-of-range readings (> 30m)
  [9.4, 10.8, 12.6].forEach((temp, idx) => {
    state.readings.unshift({
      id: `tlog-fail-${now.getTime()}-${idx}`,
      refrigeratorId: fridgeA1.id,
      pharmacyId: fridgeA1.pharmacyId,
      temperatureCelsius: temp,
      minSafeCelsius: fridgeA1.minTempCelsius,
      maxSafeCelsius: fridgeA1.maxTempCelsius,
      isOutOfRange: true,
      recordedAt: new Date(now.getTime() - (2 - idx) * 15 * 60_000).toISOString(),
      ingestedAt: now.toISOString(),
    });
  });

  if (fridgeA1.activeExcursionId) {
    saveSandboxState(state);
    return { excursionId: fridgeA1.activeExcursionId, reallocatedCount: 0, needsAttentionCount: 0 };
  }

  const a1Batches = state.batches.filter(
    (b) => b.refrigeratorId === fridgeA1.id && b.status === 'AVAILABLE',
  );
  const quarantinedBatchIds = a1Batches.map((b) => b.id);
  for (const batch of a1Batches) {
    batch.status = 'QUARANTINED';
  }
  fridgeA1.activeBatchCount = 0;
  fridgeA1.quarantinedBatchCount = quarantinedBatchIds.length;
  fridgeA1.activeExcursionId = excId;

  let reallocatedCount = 0;
  const needsAttentionIds: string[] = [];

  for (const rx of state.prescriptions) {
    if (rx.status !== 'VERIFIED' && rx.status !== 'PREPARING' && rx.status !== 'READY') continue;
    let compromised = false;

    for (const item of rx.items) {
      const affected = (item.reservations ?? []).filter(
        (r) => r.status === 'ACTIVE' && quarantinedBatchIds.includes(r.batchId),
      );
      if (affected.length === 0) continue;
      compromised = true;

      for (const res of affected) {
        res.status = 'RELEASED';
        const oldBatch = state.batches.find((b) => b.id === res.batchId);
        if (oldBatch) {
          oldBatch.quantityReserved = Math.max(0, oldBatch.quantityReserved - res.quantity);
          oldBatch.availableQuantity = oldBatch.quantityOnHand - oldBatch.quantityReserved;
          state.stockLedgers.unshift({
            id: `led-${Math.random().toString(36).slice(2, 9)}`,
            batchId: oldBatch.id,
            batchNumber: oldBatch.batchNumber,
            drugId: oldBatch.drugId,
            drugName: oldBatch.drugName,
            pharmacyId: oldBatch.pharmacyId,
            movementType: 'RELEASE',
            quantity: res.quantity,
            onHandDelta: 0,
            reservedDelta: -res.quantity,
            balanceOnHandAfter: oldBatch.quantityOnHand,
            balanceReservedAfter: oldBatch.quantityReserved,
            performedByUserId: null,
            prescriptionId: rx.id,
            reservationId: res.id,
            excursionEventId: excId,
            reason: 'Cold-chain excursion quarantine release',
            createdAt: now.toISOString(),
          });
        }
      }

      const needed = affected.reduce((sum, r) => sum + r.quantity, 0);
      const healthyBackup = state.batches.find(
        (b) =>
          b.pharmacyId === rx.pharmacyId &&
          b.drugId === item.drugId &&
          b.status === 'AVAILABLE' &&
          b.availableQuantity >= needed,
      );

      if (healthyBackup) {
        healthyBackup.quantityReserved += needed;
        healthyBackup.availableQuantity =
          healthyBackup.quantityOnHand - healthyBackup.quantityReserved;
        const newResId = `res-${Math.random().toString(36).slice(2, 9)}`;
        item.reservations = [
          ...(item.reservations ?? []),
          {
            id: newResId,
            batchId: healthyBackup.id,
            batchNumber: healthyBackup.batchNumber,
            quantity: needed,
            status: 'ACTIVE',
          },
        ];
        state.stockLedgers.unshift({
          id: `led-${Math.random().toString(36).slice(2, 9)}`,
          batchId: healthyBackup.id,
          batchNumber: healthyBackup.batchNumber,
          drugId: healthyBackup.drugId,
          drugName: healthyBackup.drugName,
          pharmacyId: healthyBackup.pharmacyId,
          movementType: 'RESERVE',
          quantity: needed,
          onHandDelta: 0,
          reservedDelta: needed,
          balanceOnHandAfter: healthyBackup.quantityOnHand,
          balanceReservedAfter: healthyBackup.quantityReserved,
          performedByUserId: null,
          prescriptionId: rx.id,
          reservationId: newResId,
          excursionEventId: excId,
          reason: 'Cold-chain FEFO re-allocation from FRIDGE-A1',
          createdAt: now.toISOString(),
        });
        reallocatedCount += 1;
      } else {
        rx.status = 'NEEDS_ATTENTION';
        needsAttentionIds.push(rx.id);
        for (const bk of state.pickupBookings) {
          if (
            bk.prescriptionId === rx.id &&
            (bk.status === 'CONFIRMED' || bk.status === 'CHECKED_IN')
          ) {
            bk.isAtRisk = true;
            bk.atRiskReason = 'Cold-chain excursion in FRIDGE-A1 affected prescription stock';
            const patientUser = state.users.find((u) => u.patientId === rx.patientId);
            if (patientUser) {
              state.notifications.unshift({
                id: `notif-${Math.random().toString(36).slice(2, 9)}`,
                userId: patientUser.id,
                pharmacyId: fridgeA1.pharmacyId,
                targetRole: 'PATIENT',
                type: 'PICKUP_AT_RISK',
                title: `Pickup booking ${bk.bookingCode} is at risk`,
                message: 'Your scheduled pickup is pending cold-chain stock re-verification.',
                relatedEntityType: 'PickupBooking',
                relatedEntityId: bk.id,
                isRead: false,
                readAt: null,
                createdAt: now.toISOString(),
              });
            }
          }
        }
      }
    }

    if (compromised && rx.status === 'NEEDS_ATTENTION') {
      const patientUser = state.users.find((u) => u.patientId === rx.patientId);
      if (patientUser) {
        state.notifications.unshift({
          id: `notif-${Math.random().toString(36).slice(2, 9)}`,
          userId: patientUser.id,
          pharmacyId: fridgeA1.pharmacyId,
          targetRole: 'PATIENT',
          type: 'PRESCRIPTION_NEEDS_ATTENTION',
          title: `Prescription ${rx.prescriptionNumber} requires pharmacy review`,
          message:
            'Cold-chain excursion quarantined reserved stock; pharmacists are reviewing backup supply.',
          relatedEntityType: 'Prescription',
          relatedEntityId: rx.id,
          isRead: false,
          readAt: null,
          createdAt: now.toISOString(),
        });
      }
    }
  }

  for (const staff of state.users.filter(
    (u) =>
      u.pharmacyId === fridgeA1.pharmacyId &&
      (u.role === 'PHARMACIST' || u.role === 'PHARMACY_ADMIN'),
  )) {
    state.notifications.unshift({
      id: `notif-${Math.random().toString(36).slice(2, 9)}`,
      userId: staff.id,
      pharmacyId: fridgeA1.pharmacyId,
      targetRole: staff.role,
      type: 'COLD_CHAIN_EXCURSION',
      title: 'Cold-chain excursion detected in FRIDGE-A1',
      message: `Peak 12.6°C (> 30 min). Quarantined ${quarantinedBatchIds.length} batches, re-allocated ${reallocatedCount}, flagged ${needsAttentionIds.length} Rx.`,
      relatedEntityType: 'ExcursionEvent',
      relatedEntityId: excId,
      isRead: false,
      readAt: null,
      createdAt: now.toISOString(),
    });
  }

  state.excursions.unshift({
    id: excId,
    refrigeratorId: fridgeA1.id,
    refrigeratorCode: 'FRIDGE-A1',
    pharmacyId: fridgeA1.pharmacyId,
    status: 'ACTIVE',
    startedAt: new Date(now.getTime() - 35 * 60_000).toISOString(),
    detectedAt: now.toISOString(),
    resolvedAt: null,
    peakTemperatureCelsius: 12.6,
    minTemperatureCelsius: 9.4,
    thresholdMinCelsius: 2,
    thresholdMaxCelsius: 8,
    quarantinedBatchIds,
    reallocatedReservationCount: reallocatedCount,
    needsAttentionPrescriptionIds: needsAttentionIds,
    resolutions: [],
  });

  saveSandboxState(state);
  return {
    excursionId: excId,
    reallocatedCount,
    needsAttentionCount: needsAttentionIds.length,
  };
}

function getActiveActor(state: SandboxState): UserProfile & { email: string } {
  const actor = state.users.find((u) => u.id === state.currentUserId);
  if (!actor) {
    throw new ApiError({ status: 401, code: 'UNAUTHORIZED', rawMessage: 'Unauthorized' });
  }
  return actor;
}

function paginate<T>(items: T[], page = 1, limit = 20) {
  const start = (page - 1) * limit;
  return {
    items: items.slice(start, start + limit),
    meta: {
      page,
      limit,
      total: items.length,
      totalPages: Math.max(1, Math.ceil(items.length / limit)),
    },
  };
}

export async function handleSandboxRequest<T>(
  path: string,
  method: string,
  body?: unknown,
  query?: Record<string, string | number | boolean | undefined | null>,
): Promise<T> {
  const state = loadSandboxState();
  const payload = (body ?? {}) as Record<string, unknown>;
  const q = query ?? {};
  const cleanPath = path.split('?')[0]!;

  // Auth routes
  if (cleanPath === '/auth/login' && method === 'POST') {
    const email = String(payload.email ?? '')
      .trim()
      .toLowerCase();
    const password = String(payload.password ?? '');
    const user = state.users.find((u) => u.email.toLowerCase() === email);
    if (!user || password !== 'DemoPass123!') {
      throw new ApiError({
        status: 401,
        code: 'INVALID_CREDENTIALS',
        rawMessage: 'Invalid credentials',
      });
    }
    state.currentUserId = user.id;
    saveSandboxState(state);
    const resp: AuthTokensResponse = {
      user,
      accessToken: `sandbox-access-${user.id}`,
      refreshToken: `sandbox-refresh-${user.id}`,
      expiresIn: 900,
    };
    return resp as T;
  }

  if (cleanPath === '/auth/register' && method === 'POST') {
    const mrn = String(payload.medicalRecordNumber ?? '')
      .trim()
      .toUpperCase();
    const dob = String(payload.dateOfBirth ?? '').trim();
    const email = String(payload.email ?? '')
      .trim()
      .toLowerCase();
    const patient = state.patients.find((p) => p.medicalRecordNumber === mrn);
    if (!patient) {
      throw new ApiError({ status: 404, code: 'PATIENT_NOT_FOUND', rawMessage: 'Not found' });
    }
    if (!patient.dateOfBirth.startsWith(dob)) {
      throw new ApiError({ status: 400, code: 'PATIENT_DOB_MISMATCH', rawMessage: 'DOB mismatch' });
    }
    const newUser: UserProfile & { email: string } = {
      id: `user-${Date.now()}`,
      email,
      fullName: patient.fullName,
      role: 'PATIENT',
      pharmacyId: null,
      patientId: patient.id,
      medicalRecordNumber: patient.medicalRecordNumber,
      licenseNumber: null,
    };
    state.users.push(newUser);
    state.currentUserId = newUser.id;
    saveSandboxState(state);
    return {
      user: newUser,
      accessToken: `sandbox-access-${newUser.id}`,
      refreshToken: `sandbox-refresh-${newUser.id}`,
      expiresIn: 900,
    } as T;
  }

  if (cleanPath === '/auth/logout' && method === 'POST') {
    state.currentUserId = null;
    saveSandboxState(state);
    return { success: true } as T;
  }

  const actor = getActiveActor(state);

  if (cleanPath === '/auth/me') {
    return actor as T;
  }

  if (cleanPath === '/pharmacies') {
    return state.pharmacies as T;
  }

  if (cleanPath === '/patients') {
    const term = String(q.search ?? '').toLowerCase();
    const filtered = term
      ? state.patients.filter(
          (p) =>
            p.fullName.toLowerCase().includes(term) ||
            p.medicalRecordNumber.toLowerCase().includes(term),
        )
      : state.patients;
    return paginate(filtered, Number(q.page || 1), Number(q.limit || 20)) as T;
  }

  if (cleanPath === '/drugs' && method === 'GET') {
    const term = String(q.search ?? '').toLowerCase();
    const filtered = state.drugs.filter((d) => {
      if (!q.includeInactive && !d.isActive) return false;
      if (q.isControlled && !d.isControlled) return false;
      if (q.requiresColdChain && !d.requiresColdChain) return false;
      if (
        term &&
        !d.genericName.toLowerCase().includes(term) &&
        !d.sku.toLowerCase().includes(term)
      ) {
        return false;
      }
      return true;
    });
    return paginate(filtered, Number(q.page || 1), Number(q.limit || 20)) as T;
  }

  if (cleanPath === '/drugs' && method === 'POST') {
    const created: Drug = {
      id: `drug-${Date.now()}`,
      sku: String(payload.sku),
      genericName: String(payload.genericName),
      form: payload.form as Drug['form'],
      strength: String(payload.strength),
      unit: String(payload.unit ?? 'unit'),
      drugClass: String(payload.drugClass),
      isControlled: Boolean(payload.isControlled),
      maxControlledQuantity: (payload.maxControlledQuantity as number | null) ?? null,
      requiresColdChain: Boolean(payload.requiresColdChain),
      reorderLevel: Number(payload.reorderLevel ?? 20),
      unitPrice: Number(payload.unitPrice ?? 0).toFixed(2),
      isActive: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    state.drugs.push(created);
    saveSandboxState(state);
    return created as T;
  }

  if (cleanPath === '/inventory/storage-locations') {
    return state.storageLocations as T;
  }

  if (cleanPath === '/inventory/overview') {
    const items = state.drugs.map((d) => {
      const matching = state.batches.filter((b) => b.drugId === d.id && b.status === 'AVAILABLE');
      const totalOnHand = matching.reduce((s, b) => s + b.quantityOnHand, 0);
      const totalReserved = matching.reduce((s, b) => s + b.quantityReserved, 0);
      const totalAvailable = totalOnHand - totalReserved;
      return {
        drugId: d.id,
        sku: d.sku,
        genericName: d.genericName,
        form: d.form,
        strength: d.strength,
        unit: d.unit,
        requiresColdChain: d.requiresColdChain,
        isControlled: d.isControlled,
        reorderLevel: d.reorderLevel,
        totalOnHand,
        totalReserved,
        totalAvailable,
        isLowStock: totalAvailable < d.reorderLevel,
        activeBatchCount: matching.length,
        earliestExpiryDate: matching[0]?.expiryDate ?? null,
      };
    });
    const filtered = q.lowStockOnly ? items.filter((i) => i.isLowStock) : items;
    return paginate(filtered, Number(q.page || 1), Number(q.limit || 20)) as T;
  }

  if (cleanPath === '/inventory/batches' && method === 'GET') {
    const filtered = state.batches.filter((b) => {
      if (q.drugId && b.drugId !== q.drugId) return false;
      if (q.status && b.status !== q.status) return false;
      return true;
    });
    return paginate(filtered, Number(q.page || 1), Number(q.limit || 20)) as T;
  }

  if (cleanPath === '/inventory/ledger') {
    return paginate(state.stockLedgers, Number(q.page || 1), Number(q.limit || 20)) as T;
  }

  if (cleanPath === '/prescriptions' && method === 'GET') {
    const filtered = state.prescriptions.filter((rx) => {
      if (actor.role === 'PATIENT' && rx.patientId !== actor.patientId) return false;
      if (actor.role === 'DOCTOR' && rx.doctorId !== actor.id) return false;
      if (q.status && rx.status !== q.status) return false;
      return true;
    });
    return paginate(filtered, Number(q.page || 1), Number(q.limit || 20)) as T;
  }

  if (cleanPath === '/prescriptions' && method === 'POST') {
    const pt = state.patients.find((p) => p.id === payload.patientId);
    const rawItems = (payload.items as Array<Record<string, unknown>>) ?? [];
    const created: PrescriptionDetail = {
      id: `rx-${Date.now()}`,
      prescriptionNumber: `RX-2026-${Math.floor(200 + Math.random() * 799)}`,
      pharmacyId: String(payload.pharmacyId),
      patientId: String(payload.patientId),
      patientName: pt?.fullName ?? 'Outpatient',
      patientMrn: pt?.medicalRecordNumber ?? null,
      doctorId: actor.id,
      status: 'SUBMITTED',
      isCompounded: Boolean(payload.isCompounded),
      clinicalNotes: (payload.clinicalNotes as string) || null,
      submittedAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 3 * 86_400_000).toISOString(),
      serviceTime: {
        targetMinutes: payload.isCompounded ? 60 : 30,
        waitingMinutes: null,
        withinTarget: null,
      },
      items: rawItems.map((it, i) => {
        const d = state.drugs.find((dr) => dr.id === it.drugId)!;
        return {
          id: `rxi-${Date.now()}-${i}`,
          drugId: d.id,
          drugSku: d.sku,
          drugName: d.genericName,
          drugStrength: d.strength,
          isControlled: d.isControlled,
          dose: String(it.dose),
          frequency: String(it.frequency),
          quantity: Number(it.quantity),
          instructions: String(it.instructions),
          reservations: [],
        };
      }),
      statusHistory: [],
    };
    state.prescriptions.unshift(created);
    saveSandboxState(state);
    return created as T;
  }

  const rxDetailMatch = cleanPath.match(/^\/prescriptions\/([^/]+)$/);
  if (rxDetailMatch && method === 'GET') {
    const found = state.prescriptions.find((r) => r.id === rxDetailMatch[1]);
    if (!found)
      throw new ApiError({ status: 404, code: 'PRESCRIPTION_NOT_FOUND', rawMessage: 'Not found' });
    return found as T;
  }

  const rxSafetyMatch = cleanPath.match(/^\/prescriptions\/([^/]+)\/safety-check$/);
  if (rxSafetyMatch) {
    const rx = state.prescriptions.find((r) => r.id === rxSafetyMatch[1])!;
    const pt = state.patients.find((p) => p.id === rx.patientId);
    const allergyConflicts = rx.items.flatMap((it) =>
      (pt?.allergies ?? [])
        .filter((a) => a.drugId === it.drugId)
        .map((a) => ({
          drugId: it.drugId,
          drugName: it.drugName || 'Drug',
          allergen: a.allergen,
          severity: a.severity,
          reactionNote: a.reactionNote,
        })),
    );
    const resp: SafetyCheckResponse = {
      prescriptionId: rx.id,
      allergyConflicts,
      interactions: [],
      requiresOverride: allergyConflicts.length > 0,
      hasControlledDrugs: rx.items.some((i) => Boolean(i.isControlled)),
      stockChecks: rx.items.map((it) => {
        const avail = state.batches
          .filter((b) => b.drugId === it.drugId && b.status === 'AVAILABLE')
          .reduce((s, b) => s + b.availableQuantity, 0);
        return {
          drugId: it.drugId,
          drugName: it.drugName || 'Drug',
          requestedQuantity: it.quantity,
          eligibleAvailableQuantity: avail,
          hasSufficientStock: avail >= it.quantity,
        };
      }),
    };
    return resp as T;
  }

  const rxActionMatch = cleanPath.match(
    /^\/prescriptions\/([^/]+)\/(verify|reject|cancel|prepare|ready|approve-controlled|dispense)$/,
  );
  if (rxActionMatch && method === 'POST') {
    const rx = state.prescriptions.find((r) => r.id === rxActionMatch[1])!;
    const action = rxActionMatch[2]!;
    const nowIso = new Date().toISOString();

    if (action === 'verify') {
      const pt = state.patients.find((p) => p.id === rx.patientId);
      const hasAllergy = rx.items.some((it) => pt?.allergies.some((a) => a.drugId === it.drugId));
      if (hasAllergy && !String(payload.overrideReason ?? '').trim()) {
        throw new ApiError({
          status: 409,
          code: 'ALLERGY_CONFLICT',
          rawMessage: 'Override required',
        });
      }
      for (const item of rx.items) {
        const batch = state.batches.find(
          (b) =>
            b.drugId === item.drugId &&
            b.status === 'AVAILABLE' &&
            b.availableQuantity >= item.quantity,
        );
        if (!batch) {
          throw new ApiError({
            status: 409,
            code: 'INSUFFICIENT_STOCK',
            rawMessage: 'Insufficient stock',
          });
        }
        batch.quantityReserved += item.quantity;
        batch.availableQuantity = batch.quantityOnHand - batch.quantityReserved;
        item.reservations = [
          {
            id: `res-${Date.now()}`,
            batchId: batch.id,
            batchNumber: batch.batchNumber,
            quantity: item.quantity,
            status: 'ACTIVE',
          },
        ];
      }
      rx.status = 'VERIFIED';
      rx.verifiedById = actor.id;
      rx.verifiedAt = nowIso;
      saveSandboxState(state);
      return {
        prescription: rx,
        warnings: [],
        overrideApplied: Boolean(payload.overrideReason),
      } as T;
    }

    if (action === 'reject') {
      rx.status = 'REJECTED';
      rx.rejectionReason = String(payload.reason ?? '');
    } else if (action === 'cancel') {
      rx.status = 'CANCELLED';
    } else if (action === 'prepare') {
      rx.status = 'PREPARING';
      rx.preparingAt = nowIso;
    } else if (action === 'ready') {
      rx.status = 'READY';
      rx.readyAt = nowIso;
    } else if (action === 'approve-controlled') {
      if (rx.verifiedById === actor.id) {
        throw new ApiError({
          status: 409,
          code: 'SAME_APPROVER_NOT_ALLOWED',
          rawMessage: 'Same approver',
        });
      }
      rx.controlledApprovedById = actor.id;
    } else if (action === 'dispense') {
      for (const item of rx.items) {
        for (const res of (item.reservations ?? []).filter((r) => r.status === 'ACTIVE')) {
          res.status = 'DISPENSED';
          const b = state.batches.find((bat) => bat.id === res.batchId);
          if (b) {
            b.quantityOnHand -= res.quantity;
            b.quantityReserved -= res.quantity;
            b.availableQuantity = b.quantityOnHand - b.quantityReserved;
            state.stockLedgers.unshift({
              id: `led-${Date.now()}`,
              batchId: b.id,
              batchNumber: b.batchNumber,
              drugId: b.drugId,
              drugName: b.drugName,
              pharmacyId: b.pharmacyId,
              movementType: 'DISPENSE',
              quantity: res.quantity,
              onHandDelta: -res.quantity,
              reservedDelta: -res.quantity,
              balanceOnHandAfter: b.quantityOnHand,
              balanceReservedAfter: b.quantityReserved,
              performedByUserId: actor.id,
              prescriptionId: rx.id,
              reservationId: res.id,
              excursionEventId: null,
              reason: `Dispensed ${rx.prescriptionNumber}`,
              createdAt: nowIso,
            });
          }
        }
      }
      rx.status = 'DISPENSED';
      rx.dispensedById = actor.id;
      rx.dispensedAt = nowIso;
    }

    saveSandboxState(state);
    return rx as T;
  }

  // Pickup routes
  if (cleanPath === '/pickup/counters' && method === 'GET') {
    return state.pickupCounters as T;
  }
  if (cleanPath === '/pickup/slots' && method === 'GET') {
    return (
      q.availableOnly ? state.pickupSlots.filter((s) => s.remainingCapacity > 0) : state.pickupSlots
    ) as T;
  }
  if (cleanPath === '/pickup/bookings' && method === 'GET') {
    const filtered = state.pickupBookings.filter((b) =>
      actor.role === 'PATIENT' ? b.patientId === actor.patientId : true,
    );
    return paginate(filtered, Number(q.page || 1), Number(q.limit || 20)) as T;
  }
  if (cleanPath === '/pickup/bookings' && method === 'POST') {
    const slot = state.pickupSlots.find((s) => s.id === payload.slotId);
    const rx = state.prescriptions.find((r) => r.id === payload.prescriptionId);
    if (!slot || slot.remainingCapacity <= 0) {
      throw new ApiError({ status: 409, code: 'SLOT_FULL', rawMessage: 'Slot full' });
    }
    slot.booked += 1;
    slot.remainingCapacity -= 1;
    const booking: PickupBooking = {
      id: `bk-${Date.now()}`,
      bookingCode: `BK-2026-${Math.floor(200 + Math.random() * 799)}`,
      prescriptionId: rx!.id,
      prescriptionNumber: rx!.prescriptionNumber,
      slotId: slot.id,
      counterCode: slot.counterCode,
      counterName: slot.counterName,
      slotStartTime: slot.startTime,
      slotEndTime: slot.endTime,
      patientId: rx!.patientId,
      status: 'CONFIRMED',
      isAtRisk: false,
      atRiskReason: null,
      checkedInAt: null,
      completedAt: null,
      cancelledAt: null,
      cancelReason: null,
      createdAt: new Date().toISOString(),
    };
    state.pickupBookings.unshift(booking);
    saveSandboxState(state);
    return booking as T;
  }

  // Cold-chain routes
  if (cleanPath === '/cold-chain/refrigerators' && method === 'GET') {
    return state.refrigerators as T;
  }
  const readingMatch = cleanPath.match(/^\/cold-chain\/refrigerators\/([^/]+)\/readings$/);
  if (readingMatch) {
    return state.readings.filter((r) => r.refrigeratorId === readingMatch[1]) as T;
  }
  if (cleanPath === '/cold-chain/excursions') {
    const filtered = q.status
      ? state.excursions.filter((e) => e.status === q.status)
      : state.excursions;
    return paginate(filtered, Number(q.page || 1), Number(q.limit || 20)) as T;
  }

  const resolveMatch = cleanPath.match(
    /^\/cold-chain\/excursions\/([^/]+)\/batches\/([^/]+)\/resolve$/,
  );
  if (resolveMatch && method === 'POST') {
    const exc = state.excursions.find((e) => e.id === resolveMatch[1])!;
    const batch = state.batches.find((b) => b.id === resolveMatch[2])!;
    const action = payload.action as 'DISCARD' | 'RELEASE';
    if (action === 'DISCARD') {
      batch.quantityOnHand = 0;
      batch.availableQuantity = 0;
      batch.status = 'DEPLETED';
    } else {
      batch.status = 'AVAILABLE';
    }
    exc.resolutions.push({
      batchId: batch.id,
      action,
      reason: String(payload.reason ?? ''),
      resolvedByUserId: actor.id,
      resolvedAt: new Date().toISOString(),
    });
    if (exc.resolutions.length >= exc.quarantinedBatchIds.length) {
      exc.status = 'RESOLVED';
      exc.resolvedAt = new Date().toISOString();
      const fridge = state.refrigerators.find((r) => r.id === exc.refrigeratorId);
      if (fridge) fridge.activeExcursionId = null;
    }
    saveSandboxState(state);
    return exc as T;
  }

  // Notifications
  if (cleanPath === '/notifications' && method === 'GET') {
    const mine = state.notifications.filter((n) => n.userId === actor.id);
    const unreadCount = mine.filter((n) => !n.isRead).length;
    const filtered = q.isRead === false ? mine.filter((n) => !n.isRead) : mine;
    return { ...paginate(filtered, 1, 50), unreadCount } as T;
  }
  const readMatch = cleanPath.match(/^\/notifications\/([^/]+)\/read$/);
  if (readMatch && method === 'PATCH') {
    const found = state.notifications.find((n) => n.id === readMatch[1])!;
    found.isRead = true;
    found.readAt = new Date().toISOString();
    saveSandboxState(state);
    return found as T;
  }
  const unreadMatch = cleanPath.match(/^\/notifications\/([^/]+)\/unread$/);
  if (unreadMatch && method === 'PATCH') {
    const found = state.notifications.find((n) => n.id === unreadMatch[1])!;
    found.isRead = false;
    found.readAt = null;
    saveSandboxState(state);
    return found as T;
  }
  if (cleanPath === '/notifications/read-all' && method === 'POST') {
    let updatedCount = 0;
    for (const n of state.notifications) {
      if (n.userId === actor.id && !n.isRead) {
        n.isRead = true;
        n.readAt = new Date().toISOString();
        updatedCount += 1;
      }
    }
    saveSandboxState(state);
    return { updatedCount } as T;
  }

  // Analytics dashboard
  if (cleanPath === '/analytics/dashboard') {
    const requestedDays = Number(q.days || 14);
    const statusMap = new Map<PrescriptionStatus, number>();
    for (const rx of state.prescriptions) {
      statusMap.set(rx.status, (statusMap.get(rx.status) ?? 0) + 1);
    }
    const nearExpiry = state.batches
      .filter(
        (b) =>
          b.quantityOnHand > 0 && new Date(b.expiryDate).getTime() <= Date.now() + 60 * 86_400_000,
      )
      .map((b) => {
        const drug = state.drugs.find((d) => d.id === b.drugId);
        const unitPrice = drug ? Number(drug.unitPrice) : 0;
        const estimatedValueAtRisk = b.quantityOnHand * unitPrice;
        return {
          batchId: b.id,
          batchNumber: b.batchNumber,
          drugId: b.drugId,
          drugName: b.drugName,
          expiryDate: b.expiryDate.slice(0, 10),
          daysUntilExpiry: Math.ceil((new Date(b.expiryDate).getTime() - Date.now()) / 86_400_000),
          quantityOnHand: b.quantityOnHand,
          unitPrice,
          estimatedValueAtRisk,
          status: b.status,
        };
      });

    const fridge =
      state.refrigerators.find((r) => r.id === q.refrigeratorId) ?? state.refrigerators[0]!;
    const fridgeReadings = state.readings
      .filter((r) => r.refrigeratorId === fridge.id)
      .slice()
      .sort((a, b) => a.recordedAt.localeCompare(b.recordedAt));

    // At least ten days of waiting time, so the chart is meaningful before
    // anyone touches the demo. Values wobble around the 30 min target and a few
    // days run over it, which the attention strip picks up.
    const baseSeries = [21, 24, 23, 26, 29, 31, 27, 24, 22, 25, 28, 26, 23, 24, 22, 27];
    const pointCount = Math.min(requestedDays, 30);
    const daily: AdminDashboardAnalytics['waitingTime']['daily'] = Array.from(
      { length: pointCount },
      (_, index) => {
        const daysAgo = pointCount - 1 - index;
        const avg = baseSeries[index % baseSeries.length]!;
        return {
          date: new Date(Date.now() - daysAgo * 86_400_000).toISOString().slice(0, 10),
          nonCompoundedAvg: avg,
          nonCompoundedP90: avg + 5 + (index % 3),
          compoundedAvg: avg + 22 + (index % 4),
          compoundedP90: avg + 30 + (index % 5),
          dispensedCount: 8 + (index % 7),
        };
      },
    );
    const average = (values: number[]) =>
      Math.round((values.reduce((sum, value) => sum + value, 0) / Math.max(1, values.length)) * 10) / 10;

    const dashboard: AdminDashboardAnalytics = {
      pharmacyId: state.pharmacies[0]!.id,
      pharmacyName: state.pharmacies[0]!.name,
      days: requestedDays,
      waitingTime: {
        nonCompoundedTargetMinutes: 30,
        compoundedTargetMinutes: 60,
        overallAvgMinutes: average(daily.map((day) => day.nonCompoundedAvg ?? 0)),
        overallP90Minutes: average(daily.map((day) => day.nonCompoundedP90 ?? 0)),
        daily,
      },
      prescriptionsByStatus: Array.from(statusMap.entries()).map(([status, count]) => ({
        status,
        count,
      })),
      topDispensedDrugs: [
        {
          drugId: state.drugs[1]!.id,
          sku: state.drugs[1]!.sku,
          genericName: state.drugs[1]!.genericName,
          totalUnitsDispensed: 20,
          dispenseMovementCount: 1,
        },
        {
          drugId: state.drugs[3]!.id,
          sku: state.drugs[3]!.sku,
          genericName: state.drugs[3]!.genericName,
          totalUnitsDispensed: 8,
          dispenseMovementCount: 1,
        },
      ],
      stockAlerts: state.drugs
        .map((d) => {
          const avail = state.batches
            .filter((b) => b.drugId === d.id && b.status === 'AVAILABLE')
            .reduce((s, b) => s + b.availableQuantity, 0);
          if (avail >= d.reorderLevel) return null;
          return {
            drugId: d.id,
            sku: d.sku,
            genericName: d.genericName,
            reorderLevel: d.reorderLevel,
            availableQuantity: avail,
            severity: avail === 0 ? ('STOCK_OUT' as const) : ('LOW_STOCK' as const),
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null),
      nearExpiry: {
        totalEstimatedValueAtRisk: nearExpiry.reduce((s, b) => s + b.estimatedValueAtRisk, 0),
        batches: nearExpiry,
      },
      pickupMetrics: {
        totalCapacity: state.pickupSlots.reduce((s, sl) => s + sl.capacity, 0),
        totalBooked: state.pickupSlots.reduce((s, sl) => s + sl.booked, 0),
        utilizationPercent: 20,
        completedCount: 4,
        noShowCount: 1,
        cancelledCount: 0,
        activeCount: state.pickupBookings.filter(
          (b) => b.status === 'CONFIRMED' || b.status === 'CHECKED_IN',
        ).length,
        noShowRatePercent: 20,
      },
      controlledDrugSummary: {
        totalControlledPrescriptionsDispensed: 0,
        movementsByType: [],
      },
      coldChainTimeline: {
        refrigeratorId: fridge.id,
        refrigeratorCode: fridge.code,
        refrigeratorName: fridge.name,
        minSafeCelsius: fridge.minTempCelsius,
        maxSafeCelsius: fridge.maxTempCelsius,
        points: fridgeReadings.map((r) => ({
          bucketTime: r.recordedAt,
          avgCelsius: r.temperatureCelsius,
          minCelsius: r.temperatureCelsius,
          maxCelsius: r.temperatureCelsius,
          readingCount: 1,
          hasOutOfRange: r.isOutOfRange,
        })),
        excursions: state.excursions.map((e) => ({
          id: e.id,
          status: e.status,
          startedAt: e.startedAt,
          resolvedAt: e.resolvedAt,
          peakTemperatureCelsius: e.peakTemperatureCelsius,
          minTemperatureCelsius: e.minTemperatureCelsius,
        })),
      },
    };
    return dashboard as T;
  }

  throw new ApiError({
    status: 404,
    code: 'NOT_FOUND',
    rawMessage: `Sandbox endpoint not implemented: ${method} ${cleanPath}`,
  });
}
