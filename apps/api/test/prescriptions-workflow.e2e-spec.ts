import { type INestApplication } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import mongoose, { type Model } from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DEMO_PASSWORD_PLAINTEXT } from '../prisma/seed-data';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { PrismaService } from '../src/database/prisma.service';
import { AuditLog, type AuditLogDocument } from '../src/database/schemas/audit-log.schema';
import { PrescriptionsSchedulerService } from '../src/prescriptions/prescriptions-scheduler.service';
import { createInMemoryInventoryDb } from './helpers/in-memory-inventory-db';

describe('Phase 4 Prescription Workflow, Safety Checks, All-or-Nothing, & Controlled Drugs (e2e)', () => {
  const testMongoUri =
    process.env.MONGODB_PHASE4_RX_TEST_URI ?? 'mongodb://127.0.0.1:27017/flowfarmaa_phase4_rx_test';

  let app: INestApplication;
  let db: ReturnType<typeof createInMemoryInventoryDb>;
  let auditLogModel: Model<AuditLogDocument>;
  let rxScheduler: PrescriptionsSchedulerService;

  let doctorToken: string;
  let pharmA1Token: string;
  let pharmA2Token: string;

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.DATABASE_URL = 'postgresql://flowfarmaa:flowfarmaa@localhost:5432/flowfarmaa_test';
    process.env.MONGODB_URI = testMongoUri;
    process.env.JWT_ACCESS_SECRET = 'test-only-flowfarmaa-jwt-access-secret-minimum-32-chars';

    db = createInMemoryInventoryDb(new Date('2026-12-07T00:00:00.000Z'));

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(db.prisma)
      .compile();

    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();

    auditLogModel = app.get<Model<AuditLogDocument>>(getModelToken(AuditLog.name));
    rxScheduler = app.get(PrescriptionsSchedulerService);
    await auditLogModel.deleteMany({});

    const login = async (email: string): Promise<string> => {
      const res = await request(app.getHttpServer())
        .post('/auth/login')
        .send({ email, password: DEMO_PASSWORD_PLAINTEXT })
        .expect(200);
      return res.body.accessToken as string;
    };

    doctorToken = await login('doctor.andi@flowfarmaa.test');
    pharmA1Token = await login('pharmacist1.depota@flowfarmaa.test');
    pharmA2Token = await login('pharmacist2.depota@flowfarmaa.test');
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
    const conn = await mongoose.createConnection(testMongoUri).asPromise();
    await conn.dropDatabase();
    await conn.close();
  });

  it('performs all-or-nothing FEFO reservation when multi-item verification fails on item 2', async () => {
    const depotAId = db.state.pharmacies[0].id;
    const patientNoAllergy = db.state.patients[9]; // MRN-2026-0010, no allergies
    const paracetamol = db.state.drugs.find((d) => d.sku === 'FF-STD-007')!; // plenty of stock (300)
    const salbutamol = db.state.drugs.find((d) => d.sku === 'FF-STD-016')!; // only 6 units in Depot A

    const paracetamolBatch = db.state.batches.find(
      (b) => b.pharmacyId === depotAId && b.drugId === paracetamol.id && b.status === 'AVAILABLE',
    )!;
    const initialReserved = paracetamolBatch.quantityReserved;
    const initialLedgerCount = db.state.stockLedgers.length;

    const createRes = await request(app.getHttpServer())
      .post('/prescriptions')
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({
        pharmacyId: depotAId,
        patientId: patientNoAllergy.id,
        items: [
          {
            drugId: paracetamol.id,
            dose: '500 mg',
            frequency: '3x daily',
            quantity: 10,
            instructions: 'Take after meals',
          },
          {
            drugId: salbutamol.id,
            dose: '100 mcg',
            frequency: 'PRN',
            quantity: 20, // exceeds available 6
            instructions: '2 puffs as needed',
          },
        ],
      })
      .expect(201);

    const verifyRes = await request(app.getHttpServer())
      .post(`/prescriptions/${createRes.body.id}/verify`)
      .set('Authorization', `Bearer ${pharmA1Token}`)
      .send({})
      .expect(409);

    expect(verifyRes.body.error.code).toBe('INSUFFICIENT_STOCK');
    expect(verifyRes.body.error.message).toContain('Salbutamola');

    // All-or-nothing rollback: Paracetamol must NOT remain reserved and no RESERVE ledger was committed
    expect(paracetamolBatch.quantityReserved).toBe(initialReserved);
    expect(db.state.stockLedgers.length).toBe(initialLedgerCount);
    expect(db.state.prescriptions.find((p) => p.id === createRes.body.id)!.status).toBe(
      'SUBMITTED',
    );
  });

  it('blocks allergy conflicts and MAJOR interactions unless overridden with reason (audit-logged), and warns on MODERATE', async () => {
    const depotAId = db.state.pharmacies[0].id;
    const budi = db.state.patients[0]; // Allergic to PENICILLIN
    const amoxicillina = db.state.drugs.find((d) => d.sku === 'FF-STD-001')!; // PENICILLIN
    const warfarina = db.state.drugs.find((d) => d.sku === 'FF-STD-008')!;
    const aspirina = db.state.drugs.find((d) => d.sku === 'FF-STD-009')!; // MAJOR interaction with Warfarina
    const lisinoprila = db.state.drugs.find((d) => d.sku === 'FF-STD-012')!;
    const ibuprofena = db.state.drugs.find((d) => d.sku === 'FF-STD-005')!; // MODERATE interaction with Lisinoprila
    const cleanPatient = db.state.patients[10]; // No allergies

    // 1. Allergy conflict -> blocked without override, succeeds with overrideReason
    const allergyRx = await request(app.getHttpServer())
      .post('/prescriptions')
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({
        pharmacyId: depotAId,
        patientId: budi.id,
        items: [
          {
            drugId: amoxicillina.id,
            dose: '500 mg',
            frequency: '3x daily',
            quantity: 9,
            instructions: 'Finish full course',
          },
        ],
      })
      .expect(201);

    const blockedAllergy = await request(app.getHttpServer())
      .post(`/prescriptions/${allergyRx.body.id}/verify`)
      .set('Authorization', `Bearer ${pharmA1Token}`)
      .send({})
      .expect(409);
    expect(blockedAllergy.body.error.code).toBe('ALLERGY_CONFLICT');

    const overrideAllergy = await request(app.getHttpServer())
      .post(`/prescriptions/${allergyRx.body.id}/verify`)
      .set('Authorization', `Bearer ${pharmA1Token}`)
      .send({ overrideReason: 'Desensitization protocol approved by attending physician' })
      .expect(200);
    expect(overrideAllergy.body.overrideApplied).toBe(true);
    expect(overrideAllergy.body.prescription.status).toBe('VERIFIED');

    const overrideAudit = await auditLogModel
      .findOne({
        action: 'PRESCRIPTION_VERIFIED_WITH_OVERRIDE',
        entityId: allergyRx.body.id,
      })
      .lean();
    expect(overrideAudit).not.toBeNull();

    // 2. MAJOR interaction -> blocked without override, succeeds with overrideReason
    const majorRx = await request(app.getHttpServer())
      .post('/prescriptions')
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({
        pharmacyId: depotAId,
        patientId: cleanPatient.id,
        items: [
          {
            drugId: warfarina.id,
            dose: '2 mg',
            frequency: '1x daily',
            quantity: 5,
            instructions: 'Evening dose',
          },
          {
            drugId: aspirina.id,
            dose: '80 mg',
            frequency: '1x daily',
            quantity: 5,
            instructions: 'Morning dose',
          },
        ],
      })
      .expect(201);

    const blockedMajor = await request(app.getHttpServer())
      .post(`/prescriptions/${majorRx.body.id}/verify`)
      .set('Authorization', `Bearer ${pharmA1Token}`)
      .send({})
      .expect(409);
    expect(blockedMajor.body.error.code).toBe('INTERACTION_BLOCKED');

    const overrideMajor = await request(app.getHttpServer())
      .post(`/prescriptions/${majorRx.body.id}/verify`)
      .set('Authorization', `Bearer ${pharmA1Token}`)
      .send({ overrideReason: 'Cardiology dual anti-thrombotic regimen confirmed' })
      .expect(200);
    expect(overrideMajor.body.overrideApplied).toBe(true);

    // 3. MODERATE interaction -> verifies without override and returns warning
    const modRx = await request(app.getHttpServer())
      .post('/prescriptions')
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({
        pharmacyId: depotAId,
        patientId: cleanPatient.id,
        items: [
          {
            drugId: lisinoprila.id,
            dose: '10 mg',
            frequency: '1x daily',
            quantity: 5,
            instructions: 'Morning',
          },
          {
            drugId: ibuprofena.id,
            dose: '400 mg',
            frequency: 'PRN',
            quantity: 5,
            instructions: 'Short duration only',
          },
        ],
      })
      .expect(201);

    const modVerify = await request(app.getHttpServer())
      .post(`/prescriptions/${modRx.body.id}/verify`)
      .set('Authorization', `Bearer ${pharmA1Token}`)
      .send({})
      .expect(200);
    expect(modVerify.body.overrideApplied).toBe(false);
    expect(
      modVerify.body.warnings.some((w: { severity: string }) => w.severity === 'MODERATE'),
    ).toBe(true);
  });

  it('enforces controlled-drug quantity cap and requires a second different pharmacist before dispensing', async () => {
    const depotAId = db.state.pharmacies[0].id;
    const cleanPatient = db.state.patients[11];
    const morphina = db.state.drugs.find((d) => d.sku === 'FF-CTRL-001')!; // maxControlledQuantity = 30

    // Quantity cap exceeded -> 422 CONTROLLED_DRUG_LIMIT_EXCEEDED
    const overCapRes = await request(app.getHttpServer())
      .post('/prescriptions')
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({
        pharmacyId: depotAId,
        patientId: cleanPatient.id,
        items: [
          {
            drugId: morphina.id,
            dose: '10 mg',
            frequency: '2x daily',
            quantity: 35,
            instructions: 'Severe pain protocol',
          },
        ],
      })
      .expect(422);
    expect(overCapRes.body.error.code).toBe('CONTROLLED_DRUG_LIMIT_EXCEEDED');

    // Valid quantity -> submit -> verify (pharmA1) -> prepare -> ready
    const ctrlRx = await request(app.getHttpServer())
      .post('/prescriptions')
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({
        pharmacyId: depotAId,
        patientId: cleanPatient.id,
        items: [
          {
            drugId: morphina.id,
            dose: '10 mg',
            frequency: '2x daily',
            quantity: 10,
            instructions: 'Max 5 days',
          },
        ],
      })
      .expect(201);

    const rxId = ctrlRx.body.id as string;

    await request(app.getHttpServer())
      .post(`/prescriptions/${rxId}/verify`)
      .set('Authorization', `Bearer ${pharmA1Token}`)
      .send({})
      .expect(200);

    await request(app.getHttpServer())
      .post(`/prescriptions/${rxId}/prepare`)
      .set('Authorization', `Bearer ${pharmA1Token}`)
      .expect(200);

    await request(app.getHttpServer())
      .post(`/prescriptions/${rxId}/ready`)
      .set('Authorization', `Bearer ${pharmA1Token}`)
      .expect(200);

    // Dispense before second approval -> 409 CONTROLLED_DRUG_APPROVAL_REQUIRED
    const missingApproval = await request(app.getHttpServer())
      .post(`/prescriptions/${rxId}/dispense`)
      .set('Authorization', `Bearer ${pharmA1Token}`)
      .expect(409);
    expect(missingApproval.body.error.code).toBe('CONTROLLED_DRUG_APPROVAL_REQUIRED');

    // Same verifying pharmacist tries second approval -> 403 SAME_APPROVER_NOT_ALLOWED
    const sameApprover = await request(app.getHttpServer())
      .post(`/prescriptions/${rxId}/approve-controlled`)
      .set('Authorization', `Bearer ${pharmA1Token}`)
      .expect(403);
    expect(sameApprover.body.error.code).toBe('SAME_APPROVER_NOT_ALLOWED');

    // Second, different pharmacist (pharmA2) approves -> dispense succeeds
    await request(app.getHttpServer())
      .post(`/prescriptions/${rxId}/approve-controlled`)
      .set('Authorization', `Bearer ${pharmA2Token}`)
      .expect(200);

    const dispensed = await request(app.getHttpServer())
      .post(`/prescriptions/${rxId}/dispense`)
      .set('Authorization', `Bearer ${pharmA1Token}`)
      .expect(200);
    expect(dispensed.body.status).toBe('DISPENSED');
    expect(dispensed.body.controlledApprovedById).not.toBeNull();
  });

  it('expires stale prescriptions past validity window and releases active stock reservations', async () => {
    const depotAId = db.state.pharmacies[0].id;
    const cleanPatient = db.state.patients[12];
    const omeprazola = db.state.drugs.find((d) => d.sku === 'FF-STD-014')!;
    const batch = db.state.batches.find(
      (b) => b.pharmacyId === depotAId && b.drugId === omeprazola.id,
    )!;
    const beforeReserved = batch.quantityReserved;

    const created = await request(app.getHttpServer())
      .post('/prescriptions')
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({
        pharmacyId: depotAId,
        patientId: cleanPatient.id,
        items: [
          {
            drugId: omeprazola.id,
            dose: '20 mg',
            frequency: '1x daily',
            quantity: 14,
            instructions: 'Before breakfast',
          },
        ],
      })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/prescriptions/${created.body.id}/verify`)
      .set('Authorization', `Bearer ${pharmA1Token}`)
      .send({})
      .expect(200);

    expect(batch.quantityReserved).toBe(beforeReserved + 14);

    // Advance time 4 days past the 3-day prescription validity window
    const future = new Date(Date.now() + 4 * 86_400_000);
    const expiredCount = await rxScheduler.expireStalePrescriptions(future);
    expect(expiredCount).toBeGreaterThanOrEqual(1);
    expect(batch.quantityReserved).toBe(beforeReserved);
    expect(db.state.prescriptions.find((p) => p.id === created.body.id)!.status).toBe('EXPIRED');
  });
});
