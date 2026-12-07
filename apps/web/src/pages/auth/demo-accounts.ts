import type { UserRole } from '../../api/types';

export interface DemoAccountPreset {
  role: UserRole;
  roleLabel: string;
  name: string;
  email: string;
  password: string;
  scope: string;
  note: string;
}

export const DEMO_ACCOUNT_PRESETS: DemoAccountPreset[] = [
  {
    role: 'DOCTOR',
    roleLabel: 'Doctor',
    name: 'Dr. Andi Pratama',
    email: 'doctor.andi@flowfarmaa.test',
    password: 'DemoPass123!',
    scope: 'Hospital-wide',
    note: 'Prescribe outpatient medications',
  },
  {
    role: 'PHARMACIST',
    roleLabel: 'Pharmacist 1',
    name: 'Maya Putri',
    email: 'pharmacist1.depota@flowfarmaa.test',
    password: 'DemoPass123!',
    scope: 'Depot A (DEPOT-A)',
    note: 'Verify, prepare, mark ready, and dispense',
  },
  {
    role: 'PHARMACIST',
    roleLabel: 'Pharmacist 2',
    name: 'Bagas Pratama',
    email: 'pharmacist2.depota@flowfarmaa.test',
    password: 'DemoPass123!',
    scope: 'Depot A (DEPOT-A)',
    note: 'Second approver for controlled drugs',
  },
  {
    role: 'PATIENT',
    roleLabel: 'Patient',
    name: 'Budi Santoso',
    email: 'patient.budi@flowfarmaa.test',
    password: 'DemoPass123!',
    scope: 'MRN-2026-0001',
    note: 'Track status and book a pickup slot',
  },
  {
    role: 'PATIENT',
    roleLabel: 'Patient 2',
    name: 'Nadia Rahman',
    email: 'patient.nadia@flowfarmaa.test',
    password: 'DemoPass123!',
    scope: 'MRN-2026-0002',
    note: 'Second patient portal account',
  },
  {
    role: 'PHARMACY_ADMIN',
    roleLabel: 'Pharmacy Admin',
    name: 'Rina Kusuma',
    email: 'admin.depota@flowfarmaa.test',
    password: 'DemoPass123!',
    scope: 'Depot A (DEPOT-A)',
    note: 'Inventory, slots, cold-chain excursions',
  },
  {
    role: 'DOCTOR',
    roleLabel: 'Doctor 2',
    name: 'Dr. Siti Hartini',
    email: 'doctor.siti@flowfarmaa.test',
    password: 'DemoPass123!',
    scope: 'Hospital-wide',
    note: 'Secondary outpatient doctor',
  },
  {
    role: 'PHARMACIST',
    roleLabel: 'Pharmacist (Depot B)',
    name: 'Dewi Lestari',
    email: 'pharmacist1.depotb@flowfarmaa.test',
    password: 'DemoPass123!',
    scope: 'Depot B (DEPOT-B)',
    note: 'Scoped exclusively to Depot B',
  },
  {
    role: 'PHARMACY_ADMIN',
    roleLabel: 'Admin (Depot B)',
    name: 'Hendra Wijaya',
    email: 'admin.depotb@flowfarmaa.test',
    password: 'DemoPass123!',
    scope: 'Depot B (DEPOT-B)',
    note: 'Depot B admin (isolated scope)',
  },
];
