import { createHash } from 'node:crypto';
import bcrypt from 'bcryptjs';
import type {
  AllergySeverity,
  BatchStatus,
  DrugForm,
  InteractionSeverity,
  LedgerMovementType,
  StorageLocationType,
  UserRole,
} from '@prisma/client';

function makeUuid(prefixHex: number, seq: number): string {
  const p = prefixHex.toString(16).padStart(8, '0');
  const s = seq.toString(16).padStart(12, '0');
  return `${p}-0000-4000-8000-${s}`;
}

function addDays(base: Date, days: number): Date {
  const d = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate()));
  d.setUTCDate(d.getUTCDate() + days);
  return d;
}

function makeUtcDateTime(base: Date, daysOffset: number, hourUtc: number, minuteUtc = 0): Date {
  return new Date(
    Date.UTC(
      base.getUTCFullYear(),
      base.getUTCMonth(),
      base.getUTCDate() + daysOffset,
      hourUtc,
      minuteUtc,
      0,
      0,
    ),
  );
}

export function hashSensorKey(rawKey: string): string {
  return createHash('sha256').update(rawKey).digest('hex');
}

export const DEMO_PASSWORD_PLAINTEXT = 'DemoPass123!';

export const DEMO_SENSOR_KEYS = {
  FRIDGE_A1: 'ff_sensor_depota_01_demo',
  FRIDGE_A2: 'ff_sensor_depota_02_demo',
  FRIDGE_B1: 'ff_sensor_depotb_01_demo',
  FRIDGE_B2: 'ff_sensor_depotb_02_demo',
} as const;

export interface SeedDataset {
  pharmacies: Array<{
    id: string;
    code: string;
    name: string;
    hospitalName: string;
    location: string;
  }>;
  users: Array<{
    id: string;
    email: string;
    passwordHash: string;
    fullName: string;
    role: UserRole;
    pharmacyId: string | null;
    licenseNumber: string | null;
  }>;
  patients: Array<{
    id: string;
    userId: string | null;
    medicalRecordNumber: string;
    fullName: string;
    dateOfBirth: Date;
    phone: string;
  }>;
  drugs: Array<{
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
  }>;
  patientAllergies: Array<{
    id: string;
    patientId: string;
    allergen: string;
    drugId: string | null;
    severity: AllergySeverity;
    reactionNote: string;
  }>;
  drugInteractions: Array<{
    id: string;
    drugAId: string;
    drugBId: string;
    severity: InteractionSeverity;
    note: string;
  }>;
  storageLocations: Array<{
    id: string;
    pharmacyId: string;
    code: string;
    name: string;
    locationType: StorageLocationType;
  }>;
  refrigerators: Array<{
    id: string;
    pharmacyId: string;
    storageLocationId: string;
    code: string;
    name: string;
    minTempCelsius: string;
    maxTempCelsius: string;
    maxExcursionMinutes: number;
    sensorApiKeyHash: string;
  }>;
  batches: Array<{
    id: string;
    pharmacyId: string;
    drugId: string;
    storageLocationId: string;
    refrigeratorId: string | null;
    batchNumber: string;
    manufacturedDate: Date;
    expiryDate: Date;
    quantityOnHand: number;
    quantityReserved: number;
    status: BatchStatus;
  }>;
  stockLedgers: Array<{
    id: string;
    batchId: string;
    pharmacyId: string;
    movementType: LedgerMovementType;
    quantity: number;
    onHandDelta: number;
    reservedDelta: number;
    balanceOnHandAfter: number;
    balanceReservedAfter: number;
    performedByUserId: string;
    reason: string;
  }>;
  pickupCounters: Array<{
    id: string;
    pharmacyId: string;
    code: string;
    name: string;
  }>;
  pickupSlots: Array<{
    id: string;
    counterId: string;
    slotDate: Date;
    startTime: Date;
    endTime: Date;
    capacity: number;
    booked: number;
  }>;
}

/**
 * Builds deterministic fictional seed data for FlowFarmaa.
 * All names, MRNs, drugs, and quantities are strictly fictional for educational use.
 */
export function buildSeedDataset(referenceDate: Date = new Date()): SeedDataset {
  const demoPasswordHash = bcrypt.hashSync(DEMO_PASSWORD_PLAINTEXT, 10);

  // 1 Hospital, 2 Pharmacy Depots
  const depotAId = makeUuid(1, 1);
  const depotBId = makeUuid(1, 2);
  const pharmacies: SeedDataset['pharmacies'] = [
    {
      id: depotAId,
      code: 'DEPOT-A',
      name: 'Main Outpatient Pharmacy',
      hospitalName: 'RS Pendidikan Nusantara (Fictional)',
      location: 'Outpatient Pavilion, Ground Floor',
    },
    {
      id: depotBId,
      code: 'DEPOT-B',
      name: 'East Wing Specialty Pharmacy',
      hospitalName: 'RS Pendidikan Nusantara (Fictional)',
      location: 'East Wing Clinic, 2nd Floor',
    },
  ];

  // Demo Users across all 4 roles
  const adminAId = makeUuid(2, 1);
  const adminBId = makeUuid(2, 2);
  const pharmA1Id = makeUuid(2, 3);
  const pharmA2Id = makeUuid(2, 4);
  const pharmB1Id = makeUuid(2, 5);
  const docAndiId = makeUuid(2, 6);
  const docSitiId = makeUuid(2, 7);
  const patientUser1Id = makeUuid(2, 8);
  const patientUser2Id = makeUuid(2, 9);

  const users: SeedDataset['users'] = [
    {
      id: adminAId,
      email: 'admin.depota@flowfarmaa.test',
      passwordHash: demoPasswordHash,
      fullName: 'Rina Kusuma (Demo Admin Depot A)',
      role: 'PHARMACY_ADMIN',
      pharmacyId: depotAId,
      licenseNumber: 'SIPA-FICT-001',
    },
    {
      id: adminBId,
      email: 'admin.depotb@flowfarmaa.test',
      passwordHash: demoPasswordHash,
      fullName: 'Hendra Wijaya (Demo Admin Depot B)',
      role: 'PHARMACY_ADMIN',
      pharmacyId: depotBId,
      licenseNumber: 'SIPA-FICT-002',
    },
    {
      id: pharmA1Id,
      email: 'pharmacist1.depota@flowfarmaa.test',
      passwordHash: demoPasswordHash,
      fullName: 'Maya Putri (Demo Pharmacist 1 - Depot A)',
      role: 'PHARMACIST',
      pharmacyId: depotAId,
      licenseNumber: 'SIPA-FICT-101',
    },
    {
      id: pharmA2Id,
      email: 'pharmacist2.depota@flowfarmaa.test',
      passwordHash: demoPasswordHash,
      fullName: 'Bagas Pratama (Demo Pharmacist 2 - Depot A)',
      role: 'PHARMACIST',
      pharmacyId: depotAId,
      licenseNumber: 'SIPA-FICT-102',
    },
    {
      id: pharmB1Id,
      email: 'pharmacist1.depotb@flowfarmaa.test',
      passwordHash: demoPasswordHash,
      fullName: 'Lestari Dewi (Demo Pharmacist 1 - Depot B)',
      role: 'PHARMACIST',
      pharmacyId: depotBId,
      licenseNumber: 'SIPA-FICT-201',
    },
    {
      id: docAndiId,
      email: 'doctor.andi@flowfarmaa.test',
      passwordHash: demoPasswordHash,
      fullName: 'dr. Andi Santoso (Demo Doctor)',
      role: 'DOCTOR',
      pharmacyId: null,
      licenseNumber: 'SIP-FICT-301',
    },
    {
      id: docSitiId,
      email: 'doctor.siti@flowfarmaa.test',
      passwordHash: demoPasswordHash,
      fullName: 'dr. Siti Rahma (Demo Doctor)',
      role: 'DOCTOR',
      pharmacyId: null,
      licenseNumber: 'SIP-FICT-302',
    },
    {
      id: patientUser1Id,
      email: 'patient.budi@flowfarmaa.test',
      passwordHash: demoPasswordHash,
      fullName: 'Budi Hartono (Demo Patient)',
      role: 'PATIENT',
      pharmacyId: null,
      licenseNumber: null,
    },
    {
      id: patientUser2Id,
      email: 'patient.nadia@flowfarmaa.test',
      passwordHash: demoPasswordHash,
      fullName: 'Nadia Permata (Demo Patient)',
      role: 'PATIENT',
      pharmacyId: null,
      licenseNumber: null,
    },
  ];

  // 16 Fictional Patients (first 2 linked to demo PATIENT accounts; 14 unlinked for Phase 2 registration)
  const patientSeeds: Array<{ name: string; dob: string; userId: string | null }> = [
    { name: 'Budi Hartono', dob: '1988-04-12', userId: patientUser1Id },
    { name: 'Nadia Permata', dob: '1994-09-23', userId: patientUser2Id },
    { name: 'Citra Anggraini', dob: '1991-01-15', userId: null },
    { name: 'Dimas Saputra', dob: '1979-07-30', userId: null },
    { name: 'Eka Wulandari', dob: '1985-11-05', userId: null },
    { name: 'Fajar Nugroho', dob: '1997-03-19', userId: null },
    { name: 'Gita Maharani', dob: '1968-12-08', userId: null },
    { name: 'Hadi Kurniawan', dob: '1982-06-21', userId: null },
    { name: 'Indah Sari', dob: '1995-08-14', userId: null },
    { name: 'Joko Susilo', dob: '1973-02-27', userId: null },
    { name: 'Kartika Dewi', dob: '1990-10-03', userId: null },
    { name: 'Lukman Hakim', dob: '1986-05-17', userId: null },
    { name: 'Mira Melati', dob: '1999-07-09', userId: null },
    { name: 'Nanda Prasetyo', dob: '1976-09-11', userId: null },
    { name: 'Oki Ramadhan', dob: '1984-01-25', userId: null },
    { name: 'Putri Ayuningtyas', dob: '1993-12-18', userId: null },
  ];

  const patients: SeedDataset['patients'] = patientSeeds.map((p, idx) => ({
    id: makeUuid(3, idx + 1),
    userId: p.userId,
    medicalRecordNumber: `MRN-2026-${String(idx + 1).padStart(4, '0')}`,
    fullName: p.name,
    dateOfBirth: new Date(`${p.dob}T00:00:00.000Z`),
    phone: `0800-0000-${String(1001 + idx)}`,
  }));

  // 25 Fictional/Generic Outpatient Drugs:
  // - 3 Controlled drugs
  // - 4 Cold-chain drugs
  // - 18 Standard outpatient drugs
  const drugSpecs: Array<{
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
  }> = [
    // 0..2 Controlled (3)
    {
      sku: 'FF-CTRL-001',
      genericName: 'Morphina Sulfate (Fictional)',
      form: 'TABLET',
      strength: '10 mg',
      unit: 'tablet',
      drugClass: 'OPIOID',
      isControlled: true,
      maxControlledQuantity: 30,
      requiresColdChain: false,
      reorderLevel: 20,
      unitPrice: '15000.00',
    },
    {
      sku: 'FF-CTRL-002',
      genericName: 'Diazepora (Fictional)',
      form: 'TABLET',
      strength: '5 mg',
      unit: 'tablet',
      drugClass: 'BENZODIAZEPINE',
      isControlled: true,
      maxControlledQuantity: 20,
      requiresColdChain: false,
      reorderLevel: 25,
      unitPrice: '4500.00',
    },
    {
      sku: 'FF-CTRL-003',
      genericName: 'Fentanora Citrate (Fictional)',
      form: 'INJECTION',
      strength: '50 mcg/mL',
      unit: 'ampoule',
      drugClass: 'OPIOID',
      isControlled: true,
      maxControlledQuantity: 10,
      requiresColdChain: false,
      reorderLevel: 15,
      unitPrice: '42000.00',
    },
    // 3..6 Cold-Chain (4)
    {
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
    },
    {
      sku: 'FF-COLD-002',
      genericName: 'Insulin Asparta-F',
      form: 'VIAL_PEN',
      strength: '100 IU/mL',
      unit: 'pen',
      drugClass: 'INSULIN',
      isControlled: false,
      maxControlledQuantity: null,
      requiresColdChain: true,
      reorderLevel: 15,
      unitPrice: '125000.00',
    },
    {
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
    },
    {
      sku: 'FF-COLD-004',
      genericName: 'Epoetin Alfa-F',
      form: 'INJECTION',
      strength: '4000 IU/mL',
      unit: 'syringe',
      drugClass: 'ERYTHROPOIETIN',
      isControlled: false,
      maxControlledQuantity: null,
      requiresColdChain: true,
      reorderLevel: 10,
      unitPrice: '210000.00',
    },
    // 7..24 Standard Outpatient (18)
    {
      sku: 'FF-STD-001',
      genericName: 'Amoxicillina',
      form: 'CAPSULE',
      strength: '500 mg',
      unit: 'capsule',
      drugClass: 'PENICILLIN',
      isControlled: false,
      maxControlledQuantity: null,
      requiresColdChain: false,
      reorderLevel: 50,
      unitPrice: '1200.00',
    },
    {
      sku: 'FF-STD-002',
      genericName: 'Ampicillina',
      form: 'CAPSULE',
      strength: '500 mg',
      unit: 'capsule',
      drugClass: 'PENICILLIN',
      isControlled: false,
      maxControlledQuantity: null,
      requiresColdChain: false,
      reorderLevel: 30,
      unitPrice: '1100.00',
    },
    {
      sku: 'FF-STD-003',
      genericName: 'Cefadroxila',
      form: 'CAPSULE',
      strength: '500 mg',
      unit: 'capsule',
      drugClass: 'CEPHALOSPORIN',
      isControlled: false,
      maxControlledQuantity: null,
      requiresColdChain: false,
      reorderLevel: 30,
      unitPrice: '1800.00',
    },
    {
      sku: 'FF-STD-004',
      genericName: 'Azithromycina',
      form: 'TABLET',
      strength: '500 mg',
      unit: 'tablet',
      drugClass: 'MACROLIDE',
      isControlled: false,
      maxControlledQuantity: null,
      requiresColdChain: false,
      reorderLevel: 25,
      unitPrice: '5500.00',
    },
    {
      sku: 'FF-STD-005',
      genericName: 'Ibuprofena',
      form: 'TABLET',
      strength: '400 mg',
      unit: 'tablet',
      drugClass: 'NSAID',
      isControlled: false,
      maxControlledQuantity: null,
      requiresColdChain: false,
      reorderLevel: 60,
      unitPrice: '800.00',
    },
    {
      sku: 'FF-STD-006',
      genericName: 'Naproxena',
      form: 'TABLET',
      strength: '500 mg',
      unit: 'tablet',
      drugClass: 'NSAID',
      isControlled: false,
      maxControlledQuantity: null,
      requiresColdChain: false,
      reorderLevel: 30,
      unitPrice: '1500.00',
    },
    {
      sku: 'FF-STD-007',
      genericName: 'Paracetamola',
      form: 'TABLET',
      strength: '500 mg',
      unit: 'tablet',
      drugClass: 'ANALGESIC',
      isControlled: false,
      maxControlledQuantity: null,
      requiresColdChain: false,
      reorderLevel: 100,
      unitPrice: '400.00',
    },
    {
      sku: 'FF-STD-008',
      genericName: 'Warfarina',
      form: 'TABLET',
      strength: '2 mg',
      unit: 'tablet',
      drugClass: 'ANTICOAGULANT',
      isControlled: false,
      maxControlledQuantity: null,
      requiresColdChain: false,
      reorderLevel: 30,
      unitPrice: '2200.00',
    },
    {
      sku: 'FF-STD-009',
      genericName: 'Aspirina (Low Dose)',
      form: 'TABLET',
      strength: '80 mg',
      unit: 'tablet',
      drugClass: 'NSAID',
      isControlled: false,
      maxControlledQuantity: null,
      requiresColdChain: false,
      reorderLevel: 50,
      unitPrice: '600.00',
    },
    {
      sku: 'FF-STD-010',
      genericName: 'Simvastatina',
      form: 'TABLET',
      strength: '20 mg',
      unit: 'tablet',
      drugClass: 'STATIN',
      isControlled: false,
      maxControlledQuantity: null,
      requiresColdChain: false,
      reorderLevel: 40,
      unitPrice: '1400.00',
    },
    {
      sku: 'FF-STD-011',
      genericName: 'Clarithromycina',
      form: 'TABLET',
      strength: '500 mg',
      unit: 'tablet',
      drugClass: 'MACROLIDE',
      isControlled: false,
      maxControlledQuantity: null,
      requiresColdChain: false,
      reorderLevel: 20,
      unitPrice: '6200.00',
    },
    {
      sku: 'FF-STD-012',
      genericName: 'Lisinoprila',
      form: 'TABLET',
      strength: '10 mg',
      unit: 'tablet',
      drugClass: 'ACE_INHIBITOR',
      isControlled: false,
      maxControlledQuantity: null,
      requiresColdChain: false,
      reorderLevel: 40,
      unitPrice: '1300.00',
    },
    {
      sku: 'FF-STD-013',
      genericName: 'Metformina',
      form: 'TABLET',
      strength: '500 mg',
      unit: 'tablet',
      drugClass: 'BIGUANIDE',
      isControlled: false,
      maxControlledQuantity: null,
      requiresColdChain: false,
      reorderLevel: 80,
      unitPrice: '700.00',
    },
    {
      sku: 'FF-STD-014',
      genericName: 'Omeprazola',
      form: 'CAPSULE',
      strength: '20 mg',
      unit: 'capsule',
      drugClass: 'PPI',
      isControlled: false,
      maxControlledQuantity: null,
      requiresColdChain: false,
      reorderLevel: 50,
      unitPrice: '1100.00',
    },
    {
      sku: 'FF-STD-015',
      genericName: 'Clopidogrela',
      form: 'TABLET',
      strength: '75 mg',
      unit: 'tablet',
      drugClass: 'ANTIPLATELET',
      isControlled: false,
      maxControlledQuantity: null,
      requiresColdChain: false,
      reorderLevel: 35,
      unitPrice: '3100.00',
    },
    {
      sku: 'FF-STD-016',
      genericName: 'Salbutamola',
      form: 'INHALER',
      strength: '100 mcg/actuation',
      unit: 'canister',
      drugClass: 'BRONCHODILATOR',
      isControlled: false,
      maxControlledQuantity: null,
      requiresColdChain: false,
      reorderLevel: 12,
      unitPrice: '68000.00',
    },
    {
      sku: 'FF-STD-017',
      genericName: 'Cotrimoxazola',
      form: 'TABLET',
      strength: '480 mg',
      unit: 'tablet',
      drugClass: 'SULFONAMIDE',
      isControlled: false,
      maxControlledQuantity: null,
      requiresColdChain: false,
      reorderLevel: 30,
      unitPrice: '900.00',
    },
    {
      sku: 'FF-STD-018',
      genericName: 'Cetirizina',
      form: 'SYRUP',
      strength: '5 mg/5 mL',
      unit: 'bottle',
      drugClass: 'ANTIHISTAMINE',
      isControlled: false,
      maxControlledQuantity: null,
      requiresColdChain: false,
      reorderLevel: 15,
      unitPrice: '18500.00',
    },
  ];

  const drugs: SeedDataset['drugs'] = drugSpecs.map((d, idx) => ({
    id: makeUuid(4, idx + 1),
    ...d,
  }));

  const drugBySku = new Map(drugs.map((d) => [d.sku, d]));
  const getDrugId = (sku: string): string => {
    const found = drugBySku.get(sku);
    if (!found) {
      throw new Error(`Missing seed drug SKU: ${sku}`);
    }
    return found.id;
  };

  // Patient Allergies (9 fictional allergy entries)
  const patientAllergies: SeedDataset['patientAllergies'] = [
    {
      id: makeUuid(5, 1),
      patientId: patients[0].id,
      allergen: 'PENICILLIN',
      drugId: getDrugId('FF-STD-001'),
      severity: 'SEVERE',
      reactionNote: 'Fictional urticaria and bronchospasm warning',
    },
    {
      id: makeUuid(5, 2),
      patientId: patients[1].id,
      allergen: 'NSAID',
      drugId: getDrugId('FF-STD-005'),
      severity: 'MODERATE',
      reactionNote: 'Fictional angioedema history',
    },
    {
      id: makeUuid(5, 3),
      patientId: patients[2].id,
      allergen: 'SULFONAMIDE',
      drugId: getDrugId('FF-STD-017'),
      severity: 'SEVERE',
      reactionNote: 'Fictional maculopapular rash',
    },
    {
      id: makeUuid(5, 4),
      patientId: patients[3].id,
      allergen: 'PENICILLIN',
      drugId: null,
      severity: 'MODERATE',
      reactionNote: 'Fictional class-wide penicillin sensitivity',
    },
    {
      id: makeUuid(5, 5),
      patientId: patients[4].id,
      allergen: 'CEPHALOSPORIN',
      drugId: getDrugId('FF-STD-003'),
      severity: 'MILD',
      reactionNote: 'Fictional mild pruritus',
    },
    {
      id: makeUuid(5, 6),
      patientId: patients[5].id,
      allergen: 'NSAID',
      drugId: getDrugId('FF-STD-006'),
      severity: 'SEVERE',
      reactionNote: 'Fictional GI sensitivity',
    },
    {
      id: makeUuid(5, 7),
      patientId: patients[6].id,
      allergen: 'MACROLIDE',
      drugId: getDrugId('FF-STD-004'),
      severity: 'MODERATE',
      reactionNote: 'Fictional GI intolerance',
    },
    {
      id: makeUuid(5, 8),
      patientId: patients[7].id,
      allergen: 'OPIOID',
      drugId: getDrugId('FF-CTRL-001'),
      severity: 'MODERATE',
      reactionNote: 'Fictional severe nausea',
    },
    {
      id: makeUuid(5, 9),
      patientId: patients[8].id,
      allergen: 'PENICILLIN',
      drugId: getDrugId('FF-STD-002'),
      severity: 'MILD',
      reactionNote: 'Fictional childhood rash',
    },
  ];

  // Simplified Fictional Drug Interactions (canonical drugAId < drugBId)
  const interactionPairs: Array<{
    sku1: string;
    sku2: string;
    severity: InteractionSeverity;
    note: string;
  }> = [
    {
      sku1: 'FF-STD-008',
      sku2: 'FF-STD-009',
      severity: 'MAJOR',
      note: 'Fictional interaction: Warfarina + Aspirina increases bleeding risk.',
    },
    {
      sku1: 'FF-STD-008',
      sku2: 'FF-STD-005',
      severity: 'MAJOR',
      note: 'Fictional interaction: Warfarina + Ibuprofena increases anticoagulant toxicity.',
    },
    {
      sku1: 'FF-STD-010',
      sku2: 'FF-STD-011',
      severity: 'MAJOR',
      note: 'Fictional interaction: Simvastatina + Clarithromycina raises myopathy risk.',
    },
    {
      sku1: 'FF-CTRL-001',
      sku2: 'FF-CTRL-002',
      severity: 'MAJOR',
      note: 'Fictional interaction: Opioid + Benzodiazepine CNS depression risk.',
    },
    {
      sku1: 'FF-CTRL-003',
      sku2: 'FF-CTRL-002',
      severity: 'MAJOR',
      note: 'Fictional interaction: Fentanora + Diazepora respiratory depression risk.',
    },
    {
      sku1: 'FF-STD-014',
      sku2: 'FF-STD-015',
      severity: 'MODERATE',
      note: 'Fictional interaction: Omeprazola may reduce Clopidogrela activation.',
    },
    {
      sku1: 'FF-STD-012',
      sku2: 'FF-STD-005',
      severity: 'MODERATE',
      note: 'Fictional interaction: Ibuprofena may blunt Lisinoprila antihypertensive effect.',
    },
    {
      sku1: 'FF-COLD-001',
      sku2: 'FF-STD-013',
      severity: 'MODERATE',
      note: 'Fictional interaction: Monitor for additive hypoglycemia with insulin + Metformina.',
    },
    {
      sku1: 'FF-STD-001',
      sku2: 'FF-STD-005',
      severity: 'MINOR',
      note: 'Fictional minor note: Take with food to reduce mild gastric irritation.',
    },
    {
      sku1: 'FF-STD-007',
      sku2: 'FF-STD-018',
      severity: 'MINOR',
      note: 'Fictional minor note: No significant clinical interaction expected.',
    },
  ];

  const drugInteractions: SeedDataset['drugInteractions'] = interactionPairs.map((pair, idx) => {
    const id1 = getDrugId(pair.sku1);
    const id2 = getDrugId(pair.sku2);
    const [drugAId, drugBId] = id1 < id2 ? [id1, id2] : [id2, id1];
    return {
      id: makeUuid(6, idx + 1),
      drugAId,
      drugBId,
      severity: pair.severity,
      note: pair.note,
    };
  });

  // Storage Locations (4 ambient/vault + 4 refrigerator locations) & 4 Refrigerators
  const locAAmbientId = makeUuid(7, 1);
  const locAVaultId = makeUuid(7, 2);
  const locAFridge1Id = makeUuid(7, 3);
  const locAFridge2Id = makeUuid(7, 4);
  const locBAmbientId = makeUuid(7, 5);
  const locBVaultId = makeUuid(7, 6);
  const locBFridge1Id = makeUuid(7, 7);
  const locBFridge2Id = makeUuid(7, 8);

  const storageLocations: SeedDataset['storageLocations'] = [
    {
      id: locAAmbientId,
      pharmacyId: depotAId,
      code: 'LOC-A-AMB-1',
      name: 'Depot A Main Ambient Rack',
      locationType: 'AMBIENT_SHELF',
    },
    {
      id: locAVaultId,
      pharmacyId: depotAId,
      code: 'LOC-A-VLT-1',
      name: 'Depot A Controlled Substance Vault',
      locationType: 'CONTROLLED_VAULT',
    },
    {
      id: locAFridge1Id,
      pharmacyId: depotAId,
      code: 'LOC-A-FRG-1',
      name: 'Depot A Cold-Chain Cabinet 1',
      locationType: 'REFRIGERATOR',
    },
    {
      id: locAFridge2Id,
      pharmacyId: depotAId,
      code: 'LOC-A-FRG-2',
      name: 'Depot A Cold-Chain Cabinet 2',
      locationType: 'REFRIGERATOR',
    },
    {
      id: locBAmbientId,
      pharmacyId: depotBId,
      code: 'LOC-B-AMB-1',
      name: 'Depot B Main Ambient Rack',
      locationType: 'AMBIENT_SHELF',
    },
    {
      id: locBVaultId,
      pharmacyId: depotBId,
      code: 'LOC-B-VLT-1',
      name: 'Depot B Controlled Substance Vault',
      locationType: 'CONTROLLED_VAULT',
    },
    {
      id: locBFridge1Id,
      pharmacyId: depotBId,
      code: 'LOC-B-FRG-1',
      name: 'Depot B Cold-Chain Cabinet 1',
      locationType: 'REFRIGERATOR',
    },
    {
      id: locBFridge2Id,
      pharmacyId: depotBId,
      code: 'LOC-B-FRG-2',
      name: 'Depot B Cold-Chain Cabinet 2',
      locationType: 'REFRIGERATOR',
    },
  ];

  const fridgeA1Id = makeUuid(8, 1);
  const fridgeA2Id = makeUuid(8, 2);
  const fridgeB1Id = makeUuid(8, 3);
  const fridgeB2Id = makeUuid(8, 4);

  const refrigerators: SeedDataset['refrigerators'] = [
    {
      id: fridgeA1Id,
      pharmacyId: depotAId,
      storageLocationId: locAFridge1Id,
      code: 'FRIDGE-A1',
      name: 'Depot A Insulin Fridge 1',
      minTempCelsius: '2.00',
      maxTempCelsius: '8.00',
      maxExcursionMinutes: 30,
      sensorApiKeyHash: hashSensorKey(DEMO_SENSOR_KEYS.FRIDGE_A1),
    },
    {
      id: fridgeA2Id,
      pharmacyId: depotAId,
      storageLocationId: locAFridge2Id,
      code: 'FRIDGE-A2',
      name: 'Depot A Biologics Backup Fridge 2',
      minTempCelsius: '2.00',
      maxTempCelsius: '8.00',
      maxExcursionMinutes: 30,
      sensorApiKeyHash: hashSensorKey(DEMO_SENSOR_KEYS.FRIDGE_A2),
    },
    {
      id: fridgeB1Id,
      pharmacyId: depotBId,
      storageLocationId: locBFridge1Id,
      code: 'FRIDGE-B1',
      name: 'Depot B Cold-Chain Fridge 1',
      minTempCelsius: '2.00',
      maxTempCelsius: '8.00',
      maxExcursionMinutes: 30,
      sensorApiKeyHash: hashSensorKey(DEMO_SENSOR_KEYS.FRIDGE_B1),
    },
    {
      id: fridgeB2Id,
      pharmacyId: depotBId,
      storageLocationId: locBFridge2Id,
      code: 'FRIDGE-B2',
      name: 'Depot B Cold-Chain Fridge 2',
      minTempCelsius: '2.00',
      maxTempCelsius: '8.00',
      maxExcursionMinutes: 30,
      sensorApiKeyHash: hashSensorKey(DEMO_SENSOR_KEYS.FRIDGE_B2),
    },
  ];

  // 52 Batches across Depot A and Depot B with varied expiry dates, near-expiry, expired, and low-stock scenarios
  const batches: SeedDataset['batches'] = [];
  const stockLedgers: SeedDataset['stockLedgers'] = [];
  let batchSeq = 1;

  const pushBatch = (params: {
    pharmacyId: string;
    sku: string;
    storageLocationId: string;
    refrigeratorId?: string | null;
    batchSuffix: string;
    expiryOffsetDays: number;
    quantityOnHand: number;
    status?: BatchStatus;
    actorId: string;
    reason: string;
  }): void => {
    const id = makeUuid(9, batchSeq);
    const ledgerId = makeUuid(10, batchSeq);
    const drugId = getDrugId(params.sku);
    const status: BatchStatus = params.status ?? 'AVAILABLE';
    const batchNumber = `${params.sku}-${params.batchSuffix}`;

    batches.push({
      id,
      pharmacyId: params.pharmacyId,
      drugId,
      storageLocationId: params.storageLocationId,
      refrigeratorId: params.refrigeratorId ?? null,
      batchNumber,
      manufacturedDate: addDays(referenceDate, -180),
      expiryDate: addDays(referenceDate, params.expiryOffsetDays),
      quantityOnHand: params.quantityOnHand,
      quantityReserved: 0,
      status,
    });

    stockLedgers.push({
      id: ledgerId,
      batchId: id,
      pharmacyId: params.pharmacyId,
      movementType: 'RECEIVE',
      quantity: params.quantityOnHand,
      onHandDelta: params.quantityOnHand,
      reservedDelta: 0,
      balanceOnHandAfter: params.quantityOnHand,
      balanceReservedAfter: 0,
      performedByUserId: params.actorId,
      reason: params.reason,
    });

    batchSeq += 1;
  };

  // Controlled drug batches in Depot A & Depot B vaults (6 batches)
  pushBatch({
    pharmacyId: depotAId,
    sku: 'FF-CTRL-001',
    storageLocationId: locAVaultId,
    batchSuffix: 'A1',
    expiryOffsetDays: 240,
    quantityOnHand: 60,
    actorId: adminAId,
    reason: 'Initial controlled vault stock',
  });
  pushBatch({
    pharmacyId: depotAId,
    sku: 'FF-CTRL-002',
    storageLocationId: locAVaultId,
    batchSuffix: 'A1',
    expiryOffsetDays: 300,
    quantityOnHand: 80,
    actorId: adminAId,
    reason: 'Initial controlled vault stock',
  });
  pushBatch({
    pharmacyId: depotAId,
    sku: 'FF-CTRL-003',
    storageLocationId: locAVaultId,
    batchSuffix: 'A1',
    expiryOffsetDays: 210,
    quantityOnHand: 24,
    actorId: adminAId,
    reason: 'Initial controlled vault stock',
  });
  pushBatch({
    pharmacyId: depotBId,
    sku: 'FF-CTRL-001',
    storageLocationId: locBVaultId,
    batchSuffix: 'B1',
    expiryOffsetDays: 260,
    quantityOnHand: 40,
    actorId: adminBId,
    reason: 'Initial controlled vault stock',
  });
  pushBatch({
    pharmacyId: depotBId,
    sku: 'FF-CTRL-002',
    storageLocationId: locBVaultId,
    batchSuffix: 'B1',
    expiryOffsetDays: 280,
    quantityOnHand: 50,
    actorId: adminBId,
    reason: 'Initial controlled vault stock',
  });
  pushBatch({
    pharmacyId: depotBId,
    sku: 'FF-CTRL-003',
    storageLocationId: locBVaultId,
    batchSuffix: 'B1',
    expiryOffsetDays: 190,
    quantityOnHand: 18,
    actorId: adminBId,
    reason: 'Initial controlled vault stock',
  });

  // Cold-chain batches across FRIDGE-A1, FRIDGE-A2, FRIDGE-B1, FRIDGE-B2 (10 batches)
  // Multiple fridges carry Insulin Glargina-F & Asparta-F so excursion re-allocation has fallback stock
  pushBatch({
    pharmacyId: depotAId,
    sku: 'FF-COLD-001',
    storageLocationId: locAFridge1Id,
    refrigeratorId: fridgeA1Id,
    batchSuffix: 'A1',
    expiryOffsetDays: 120,
    quantityOnHand: 25,
    actorId: adminAId,
    reason: 'Initial cold-chain delivery (Fridge A1)',
  });
  pushBatch({
    pharmacyId: depotAId,
    sku: 'FF-COLD-001',
    storageLocationId: locAFridge2Id,
    refrigeratorId: fridgeA2Id,
    batchSuffix: 'A2',
    expiryOffsetDays: 220,
    quantityOnHand: 30,
    actorId: adminAId,
    reason: 'Initial cold-chain backup delivery (Fridge A2)',
  });
  pushBatch({
    pharmacyId: depotAId,
    sku: 'FF-COLD-002',
    storageLocationId: locAFridge1Id,
    refrigeratorId: fridgeA1Id,
    batchSuffix: 'A1',
    expiryOffsetDays: 150,
    quantityOnHand: 20,
    actorId: adminAId,
    reason: 'Initial cold-chain delivery (Fridge A1)',
  });
  pushBatch({
    pharmacyId: depotAId,
    sku: 'FF-COLD-002',
    storageLocationId: locAFridge2Id,
    refrigeratorId: fridgeA2Id,
    batchSuffix: 'A2',
    expiryOffsetDays: 240,
    quantityOnHand: 25,
    actorId: adminAId,
    reason: 'Initial cold-chain backup delivery (Fridge A2)',
  });
  pushBatch({
    pharmacyId: depotAId,
    sku: 'FF-COLD-003',
    storageLocationId: locAFridge1Id,
    refrigeratorId: fridgeA1Id,
    batchSuffix: 'A1',
    expiryOffsetDays: 50,
    quantityOnHand: 6, // Below reorderLevel (8) -> low-stock + near-expiry (<60d), and no backup in A2 for NEEDS_ATTENTION test
    actorId: adminAId,
    reason: 'Initial biologic cold-chain stock (low-stock & near-expiry)',
  });
  pushBatch({
    pharmacyId: depotAId,
    sku: 'FF-COLD-004',
    storageLocationId: locAFridge2Id,
    refrigeratorId: fridgeA2Id,
    batchSuffix: 'A2',
    expiryOffsetDays: 180,
    quantityOnHand: 18,
    actorId: adminAId,
    reason: 'Initial cold-chain stock (Fridge A2)',
  });
  pushBatch({
    pharmacyId: depotBId,
    sku: 'FF-COLD-001',
    storageLocationId: locBFridge1Id,
    refrigeratorId: fridgeB1Id,
    batchSuffix: 'B1',
    expiryOffsetDays: 180,
    quantityOnHand: 22,
    actorId: adminBId,
    reason: 'Initial cold-chain delivery (Fridge B1)',
  });
  pushBatch({
    pharmacyId: depotBId,
    sku: 'FF-COLD-002',
    storageLocationId: locBFridge1Id,
    refrigeratorId: fridgeB1Id,
    batchSuffix: 'B1',
    expiryOffsetDays: 170,
    quantityOnHand: 20,
    actorId: adminBId,
    reason: 'Initial cold-chain delivery (Fridge B1)',
  });
  pushBatch({
    pharmacyId: depotBId,
    sku: 'FF-COLD-003',
    storageLocationId: locBFridge2Id,
    refrigeratorId: fridgeB2Id,
    batchSuffix: 'B2',
    expiryOffsetDays: 200,
    quantityOnHand: 12,
    actorId: adminBId,
    reason: 'Initial biologic cold-chain stock (Fridge B2)',
  });
  pushBatch({
    pharmacyId: depotBId,
    sku: 'FF-COLD-004',
    storageLocationId: locBFridge2Id,
    refrigeratorId: fridgeB2Id,
    batchSuffix: 'B2',
    expiryOffsetDays: 210,
    quantityOnHand: 15,
    actorId: adminBId,
    reason: 'Initial cold-chain stock (Fridge B2)',
  });

  // Standard outpatient drug batches (36 batches -> total 52 batches)
  // Includes multi-batch FEFO pairs, near-expiry (<60d), inside-min-shelf-life (15d), already-expired (-14d), and low-stock (< reorderLevel)
  const stdDepotABatches: Array<{
    sku: string;
    suffix: string;
    expiryDays: number;
    qty: number;
    status?: BatchStatus;
    reason: string;
  }> = [
    // Amoxicillina: 1 expired, 1 inside 30d cutoff (15d), 1 near-expiry (45d), 1 healthy (300d)
    {
      sku: 'FF-STD-001',
      suffix: 'EXP1',
      expiryDays: -14,
      qty: 30,
      status: 'EXPIRED',
      reason: 'Seeded expired batch awaiting disposal',
    },
    {
      sku: 'FF-STD-001',
      suffix: 'SHORT',
      expiryDays: 15,
      qty: 20,
      reason: 'Seeded short shelf-life batch (<30d FEFO cutoff)',
    },
    {
      sku: 'FF-STD-001',
      suffix: 'NEAR',
      expiryDays: 45,
      qty: 40,
      reason: 'Initial stock (near-expiry <60d, FEFO eligible)',
    },
    {
      sku: 'FF-STD-001',
      suffix: 'MAIN',
      expiryDays: 300,
      qty: 120,
      reason: 'Initial ambient stock',
    },
    // Ampicillina
    {
      sku: 'FF-STD-002',
      suffix: 'A1',
      expiryDays: 210,
      qty: 90,
      reason: 'Initial ambient stock',
    },
    // Cefadroxila
    {
      sku: 'FF-STD-003',
      suffix: 'A1',
      expiryDays: 250,
      qty: 75,
      reason: 'Initial ambient stock',
    },
    // Azithromycina (low-stock: qty 12 < reorderLevel 25)
    {
      sku: 'FF-STD-004',
      suffix: 'A1',
      expiryDays: 190,
      qty: 12,
      reason: 'Initial ambient stock (low-stock scenario)',
    },
    // Ibuprofena: two batches for FEFO spanning
    {
      sku: 'FF-STD-005',
      suffix: 'A1',
      expiryDays: 52,
      qty: 50,
      reason: 'Initial ambient stock (near-expiry FEFO batch)',
    },
    {
      sku: 'FF-STD-005',
      suffix: 'A2',
      expiryDays: 320,
      qty: 150,
      reason: 'Initial ambient stock',
    },
    // Naproxena
    {
      sku: 'FF-STD-006',
      suffix: 'A1',
      expiryDays: 270,
      qty: 80,
      reason: 'Initial ambient stock',
    },
    // Paracetamola: 1 expired + 1 healthy
    {
      sku: 'FF-STD-007',
      suffix: 'EXP1',
      expiryDays: -7,
      qty: 25,
      status: 'EXPIRED',
      reason: 'Seeded expired batch',
    },
    {
      sku: 'FF-STD-007',
      suffix: 'A1',
      expiryDays: 400,
      qty: 300,
      reason: 'Initial ambient stock',
    },
    // Warfarina
    {
      sku: 'FF-STD-008',
      suffix: 'A1',
      expiryDays: 230,
      qty: 90,
      reason: 'Initial ambient stock',
    },
    // Aspirina
    {
      sku: 'FF-STD-009',
      suffix: 'A1',
      expiryDays: 310,
      qty: 120,
      reason: 'Initial ambient stock',
    },
    // Simvastatina
    {
      sku: 'FF-STD-010',
      suffix: 'A1',
      expiryDays: 280,
      qty: 100,
      reason: 'Initial ambient stock',
    },
    // Clarithromycina
    {
      sku: 'FF-STD-011',
      suffix: 'A1',
      expiryDays: 220,
      qty: 60,
      reason: 'Initial ambient stock',
    },
    // Lisinoprila
    {
      sku: 'FF-STD-012',
      suffix: 'A1',
      expiryDays: 290,
      qty: 110,
      reason: 'Initial ambient stock',
    },
    // Metformina: two batches for FEFO
    {
      sku: 'FF-STD-013',
      suffix: 'A1',
      expiryDays: 55,
      qty: 60,
      reason: 'Initial ambient stock (near-expiry FEFO batch)',
    },
    {
      sku: 'FF-STD-013',
      suffix: 'A2',
      expiryDays: 365,
      qty: 200,
      reason: 'Initial ambient stock',
    },
    // Omeprazola
    {
      sku: 'FF-STD-014',
      suffix: 'A1',
      expiryDays: 260,
      qty: 140,
      reason: 'Initial ambient stock',
    },
    // Clopidogrela
    {
      sku: 'FF-STD-015',
      suffix: 'A1',
      expiryDays: 240,
      qty: 85,
      reason: 'Initial ambient stock',
    },
    // Salbutamola (low-stock: qty 6 < reorderLevel 12)
    {
      sku: 'FF-STD-016',
      suffix: 'A1',
      expiryDays: 330,
      qty: 6,
      reason: 'Initial ambient stock (low-stock scenario)',
    },
    // Cotrimoxazola
    {
      sku: 'FF-STD-017',
      suffix: 'A1',
      expiryDays: 200,
      qty: 90,
      reason: 'Initial ambient stock',
    },
    // Cetirizina
    {
      sku: 'FF-STD-018',
      suffix: 'A1',
      expiryDays: 185,
      qty: 40,
      reason: 'Initial ambient stock',
    },
  ];

  for (const b of stdDepotABatches) {
    pushBatch({
      pharmacyId: depotAId,
      sku: b.sku,
      storageLocationId: locAAmbientId,
      batchSuffix: b.suffix,
      expiryOffsetDays: b.expiryDays,
      quantityOnHand: b.qty,
      status: b.status,
      actorId: adminAId,
      reason: b.reason,
    });
  }

  // Depot B ambient stock (12 batches)
  const stdDepotBSkus = [
    'FF-STD-001',
    'FF-STD-003',
    'FF-STD-004',
    'FF-STD-005',
    'FF-STD-007',
    'FF-STD-008',
    'FF-STD-010',
    'FF-STD-012',
    'FF-STD-013',
    'FF-STD-014',
    'FF-STD-015',
    'FF-STD-018',
  ];

  stdDepotBSkus.forEach((sku, idx) => {
    pushBatch({
      pharmacyId: depotBId,
      sku,
      storageLocationId: locBAmbientId,
      batchSuffix: 'B1',
      expiryOffsetDays: 210 + idx * 10,
      quantityOnHand: 60 + idx * 5,
      actorId: adminBId,
      reason: 'Initial Depot B ambient stock',
    });
  });

  // 3 Pickup Counters + 7 Days of Slots (4 slots/day x 7 days x 3 counters = 84 slots)
  const counterA1Id = makeUuid(11, 1);
  const counterA2Id = makeUuid(11, 2);
  const counterB1Id = makeUuid(11, 3);

  const pickupCounters: SeedDataset['pickupCounters'] = [
    {
      id: counterA1Id,
      pharmacyId: depotAId,
      code: 'CTR-A1',
      name: 'Depot A Express Counter 1',
    },
    {
      id: counterA2Id,
      pharmacyId: depotAId,
      code: 'CTR-A2',
      name: 'Depot A Consultation Counter 2',
    },
    {
      id: counterB1Id,
      pharmacyId: depotBId,
      code: 'CTR-B1',
      name: 'Depot B Main Counter 1',
    },
  ];

  const slotHoursUtc = [
    { startHour: 2, endHour: 3 }, // 09:00-10:00 WIB
    { startHour: 4, endHour: 5 }, // 11:00-12:00 WIB
    { startHour: 7, endHour: 8 }, // 14:00-15:00 WIB
    { startHour: 9, endHour: 10 }, // 16:00-17:00 WIB
  ];

  const pickupSlots: SeedDataset['pickupSlots'] = [];
  let slotSeq = 1;
  for (const counter of pickupCounters) {
    for (let dayOffset = 1; dayOffset <= 7; dayOffset += 1) {
      const slotDate = addDays(referenceDate, dayOffset);
      for (const window of slotHoursUtc) {
        pickupSlots.push({
          id: makeUuid(12, slotSeq),
          counterId: counter.id,
          slotDate,
          startTime: makeUtcDateTime(referenceDate, dayOffset, window.startHour),
          endTime: makeUtcDateTime(referenceDate, dayOffset, window.endHour),
          capacity: 10,
          booked: 0,
        });
        slotSeq += 1;
      }
    }
  }

  return {
    pharmacies,
    users,
    patients,
    drugs,
    patientAllergies,
    drugInteractions,
    storageLocations,
    refrigerators,
    batches,
    stockLedgers,
    pickupCounters,
    pickupSlots,
  };
}
