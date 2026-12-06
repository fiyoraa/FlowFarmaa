import { type INestApplication } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import mongoose, { type Model } from 'mongoose';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DEMO_PASSWORD_PLAINTEXT } from '../prisma/seed-data';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { JwtTokenService } from '../src/auth/jwt-token.service';
import { PrismaService } from '../src/database/prisma.service';
import { AuditLog, type AuditLogDocument } from '../src/database/schemas/audit-log.schema';
import { PickupSchedulerService } from '../src/pickup/pickup-scheduler.service';
import { createInMemoryInventoryDb } from './helpers/in-memory-inventory-db';

describe('Phase 4 Pickup Slot Concurrency (50 parallel on cap 10) & Full Happy Path (e2e)', () => {
  const testMongoUri =
    process.env.MONGODB_PHASE4_PICKUP_TEST_URI ??
    'mongodb://127.0.0.1:27017/flowfarmaa_phase4_pickup_test';

  let app: INestApplication;
  let db: ReturnType<typeof createInMemoryInventoryDb>;
  let auditLogModel: Model<AuditLogDocument>;
  let pickupScheduler: PickupSchedulerService;
  let jwtTokenService: JwtTokenService;

  let doctorToken: string;
  let pharmA1Token: string;
  let budiToken: string;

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
    pickupScheduler = app.get(PickupSchedulerService);
    jwtTokenService = app.get(JwtTokenService);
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
    budiToken = await login('patient.budi@flowfarmaa.test');
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
    const conn = await mongoose.createConnection(testMongoUri).asPromise();
    await conn.dropDatabase();
    await conn.close();
  });

  it('proves 50 parallel pickup bookings on a slot with capacity 10 result in exactly 10 successes and 40 SLOT_FULL errors', async () => {
    const depotAId = db.state.pharmacies[0].id;
    const counterA1 = db.state.pickupCounters.find((c) => c.pharmacyId === depotAId)!;

    const futureStart = new Date(Date.now() + 2 * 86_400_000);
    const futureEnd = new Date(futureStart.getTime() + 3_600_000);
    const targetSlotId = randomUUID();
    db.state.pickupSlots.push({
      id: targetSlotId,
      counterId: counterA1.id,
      slotDate: futureStart,
      startTime: futureStart,
      endTime: futureEnd,
      capacity: 10,
      booked: 0,
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    // Register 50 patient accounts (48 temporary + Budi + Nadia, or 50 distinct temporary patients/users)
    const patientTokens: string[] = [];
    const rxIds: string[] = [];

    for (let i = 0; i < 50; i += 1) {
      const userId = randomUUID();
      const patientId = randomUUID();
      const rxId = randomUUID();
      const email = `conc.patient.${i}@flowfarmaa.test`;

      db.state.users.push({
        id: userId,
        email,
        passwordHash: db.seed.users[0].passwordHash,
        fullName: `Concurrent Patient ${i}`,
        role: 'PATIENT',
        pharmacyId: null,
        licenseNumber: null,
        isActive: true,
      });

      db.state.patients.push({
        id: patientId,
        userId,
        medicalRecordNumber: `MRN-CONC-${i}`,
        fullName: `Concurrent Patient ${i}`,
        dateOfBirth: new Date('1990-01-01T00:00:00.000Z'),
        phone: '0800-0000-0000',
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      db.state.prescriptions.push({
        id: rxId,
        prescriptionNumber: `RX-PICKUP-CONC-${i}`,
        pharmacyId: depotAId,
        patientId,
        doctorId: db.seed.users[5].id,
        status: 'READY',
        isCompounded: false,
        submittedAt: new Date(),
        readyAt: new Date(),
        expiresAt: new Date(Date.now() + 3 * 86_400_000),
      });

      const { accessToken } = jwtTokenService.signAccessToken({
        sub: userId,
        email,
        role: 'PATIENT',
        pharmacyId: null,
        patientId,
      });
      patientTokens.push(accessToken);
      rxIds.push(rxId);
    }

    const responses = await Promise.all(
      patientTokens.map((token, idx) =>
        request(app.getHttpServer())
          .post('/pickup/bookings')
          .set('Authorization', `Bearer ${token}`)
          .send({
            prescriptionId: rxIds[idx],
            slotId: targetSlotId,
          }),
      ),
    );

    const successes = responses.filter((r) => r.status === 201);
    const fullRejections = responses.filter((r) => r.status === 409);

    expect(successes).toHaveLength(10);
    expect(fullRejections).toHaveLength(40);
    for (const reject of fullRejections) {
      expect(reject.body.error.code).toBe('SLOT_FULL');
    }

    const slotState = db.state.pickupSlots.find((s) => s.id === targetSlotId)!;
    expect(slotState.booked).toBe(10);
  });

  it('executes the full happy path: submit -> verify -> prepare -> ready -> book slot -> check in -> dispense with accurate stock and ledger', async () => {
    const depotAId = db.state.pharmacies[0].id;
    const budi = db.state.patients[0];
    const cetirizina = db.state.drugs.find((d) => d.sku === 'FF-STD-018')!; // no allergy for Budi, qty 40
    const batch = db.state.batches.find(
      (b) => b.pharmacyId === depotAId && b.drugId === cetirizina.id,
    )!;
    const initialOnHand = batch.quantityOnHand;
    const initialReserved = batch.quantityReserved;

    const counterA1 = db.state.pickupCounters.find((c) => c.pharmacyId === depotAId)!;
    const futureStart = new Date(Date.now() + 3 * 86_400_000);
    const futureEnd = new Date(futureStart.getTime() + 3_600_000);
    const happySlotId = randomUUID();
    db.state.pickupSlots.push({
      id: happySlotId,
      counterId: counterA1.id,
      slotDate: futureStart,
      startTime: futureStart,
      endTime: futureEnd,
      capacity: 10,
      booked: 0,
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    // 1. Doctor submits prescription
    const submitRes = await request(app.getHttpServer())
      .post('/prescriptions')
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({
        pharmacyId: depotAId,
        patientId: budi.id,
        isCompounded: false,
        items: [
          {
            drugId: cetirizina.id,
            dose: '5 mL',
            frequency: '1x nightly',
            quantity: 2,
            instructions: 'Take at bedtime',
          },
        ],
      })
      .expect(201);
    const rxId = submitRes.body.id as string;
    expect(submitRes.body.status).toBe('SUBMITTED');

    // Patient cannot book a slot while prescription is SUBMITTED
    const notReadyRes = await request(app.getHttpServer())
      .post('/pickup/bookings')
      .set('Authorization', `Bearer ${budiToken}`)
      .send({ prescriptionId: rxId, slotId: happySlotId })
      .expect(409);
    expect(notReadyRes.body.error.code).toBe('PRESCRIPTION_NOT_READY');

    // 2. Pharmacist verifies -> reserves 2 units FEFO
    const verifyRes = await request(app.getHttpServer())
      .post(`/prescriptions/${rxId}/verify`)
      .set('Authorization', `Bearer ${pharmA1Token}`)
      .send({})
      .expect(200);
    expect(verifyRes.body.prescription.status).toBe('VERIFIED');
    expect(batch.quantityReserved).toBe(initialReserved + 2);

    // 3. Pharmacist prepares -> marks READY
    await request(app.getHttpServer())
      .post(`/prescriptions/${rxId}/prepare`)
      .set('Authorization', `Bearer ${pharmA1Token}`)
      .expect(200);

    const readyRes = await request(app.getHttpServer())
      .post(`/prescriptions/${rxId}/ready`)
      .set('Authorization', `Bearer ${pharmA1Token}`)
      .expect(200);
    expect(readyRes.body.status).toBe('READY');

    // 4. Patient books pickup slot
    const bookRes = await request(app.getHttpServer())
      .post('/pickup/bookings')
      .set('Authorization', `Bearer ${budiToken}`)
      .send({ prescriptionId: rxId, slotId: happySlotId })
      .expect(201);
    const bookingId = bookRes.body.id as string;
    expect(bookRes.body.status).toBe('CONFIRMED');

    // 5. Pharmacist checks patient in
    const checkInRes = await request(app.getHttpServer())
      .post(`/pickup/bookings/${bookingId}/check-in`)
      .set('Authorization', `Bearer ${pharmA1Token}`)
      .expect(200);
    expect(checkInRes.body.status).toBe('CHECKED_IN');

    // 6. Pharmacist dispenses -> deducts onHand, clears reserved, completes pickup booking
    const dispenseRes = await request(app.getHttpServer())
      .post(`/prescriptions/${rxId}/dispense`)
      .set('Authorization', `Bearer ${pharmA1Token}`)
      .expect(200);

    expect(dispenseRes.body.status).toBe('DISPENSED');
    expect(dispenseRes.body.serviceTime.waitingMinutes).toBeTypeOf('number');
    expect(dispenseRes.body.statusHistory.map((h: { toStatus: string }) => h.toStatus)).toEqual([
      'SUBMITTED',
      'VERIFIED',
      'PREPARING',
      'READY',
      'DISPENSED',
    ]);

    expect(batch.quantityOnHand).toBe(initialOnHand - 2);
    expect(batch.quantityReserved).toBe(initialReserved);

    const completedBooking = db.state.pickupBookings.find((b) => b.id === bookingId)!;
    expect(completedBooking.status).toBe('COMPLETED');

    // Ledger sum invariant holds
    const batchLedger = db.state.stockLedgers.filter((l) => l.batchId === batch.id);
    expect(batchLedger.reduce((sum, l) => sum + l.onHandDelta, 0)).toBe(batch.quantityOnHand);
    expect(batchLedger.reduce((sum, l) => sum + l.reservedDelta, 0)).toBe(batch.quantityReserved);
  });

  it('enforces cancellation cutoff, frees slot on valid cancel, blocks AT_RISK check-in, and marks past CONFIRMED bookings NO_SHOW', async () => {
    const depotAId = db.state.pharmacies[0].id;
    const budi = db.state.patients[0];
    const counterA1 = db.state.pickupCounters.find((c) => c.pharmacyId === depotAId)!;

    // 1. Slot starting in 10 minutes (< 30m cutoff) -> cancel rejected with CANCEL_CUTOFF_PASSED
    const soonStart = new Date(Date.now() + 10 * 60_000);
    const soonEnd = new Date(soonStart.getTime() + 3_600_000);
    const soonSlotId = randomUUID();
    db.state.pickupSlots.push({
      id: soonSlotId,
      counterId: counterA1.id,
      slotDate: soonStart,
      startTime: soonStart,
      endTime: soonEnd,
      capacity: 5,
      booked: 0,
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const readyRx1Id = randomUUID();
    db.state.prescriptions.push({
      id: readyRx1Id,
      prescriptionNumber: 'RX-CUTOFF-01',
      pharmacyId: depotAId,
      patientId: budi.id,
      doctorId: db.seed.users[5].id,
      status: 'READY',
      isCompounded: false,
      submittedAt: new Date(),
      readyAt: new Date(),
      expiresAt: new Date(Date.now() + 3 * 86_400_000),
    });

    const bookedSoon = await request(app.getHttpServer())
      .post('/pickup/bookings')
      .set('Authorization', `Bearer ${budiToken}`)
      .send({ prescriptionId: readyRx1Id, slotId: soonSlotId })
      .expect(201);

    const cutoffReject = await request(app.getHttpServer())
      .post(`/pickup/bookings/${bookedSoon.body.id}/cancel`)
      .set('Authorization', `Bearer ${budiToken}`)
      .send({ reason: 'Too late to cancel' })
      .expect(409);
    expect(cutoffReject.body.error.code).toBe('CANCEL_CUTOFF_PASSED');

    // Marking booking AT_RISK blocks check-in with SLOT_AT_RISK
    db.state.pickupBookings.find((b) => b.id === bookedSoon.body.id)!.isAtRisk = true;
    const atRiskRes = await request(app.getHttpServer())
      .post(`/pickup/bookings/${bookedSoon.body.id}/check-in`)
      .set('Authorization', `Bearer ${pharmA1Token}`)
      .expect(409);
    expect(atRiskRes.body.error.code).toBe('SLOT_AT_RISK');

    // Advance time past slot end -> NO_SHOW scheduler marks it NO_SHOW
    const afterSlotEnd = new Date(soonEnd.getTime() + 60_000);
    const noShowCount = await pickupScheduler.markPastConfirmedBookingsNoShow(afterSlotEnd);
    expect(noShowCount).toBeGreaterThanOrEqual(1);
    expect(db.state.pickupBookings.find((b) => b.id === bookedSoon.body.id)!.status).toBe(
      'NO_SHOW',
    );

    // 2. Slot starting in 4 hours (> 30m cutoff) -> cancel succeeds and decrements slot.booked
    const farStart = new Date(Date.now() + 4 * 3_600_000);
    const farEnd = new Date(farStart.getTime() + 3_600_000);
    const farSlotId = randomUUID();
    db.state.pickupSlots.push({
      id: farSlotId,
      counterId: counterA1.id,
      slotDate: farStart,
      startTime: farStart,
      endTime: farEnd,
      capacity: 5,
      booked: 0,
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const readyRx2Id = randomUUID();
    db.state.prescriptions.push({
      id: readyRx2Id,
      prescriptionNumber: 'RX-CANCEL-02',
      pharmacyId: depotAId,
      patientId: budi.id,
      doctorId: db.seed.users[5].id,
      status: 'READY',
      isCompounded: false,
      submittedAt: new Date(),
      readyAt: new Date(),
      expiresAt: new Date(Date.now() + 3 * 86_400_000),
    });

    const bookedFar = await request(app.getHttpServer())
      .post('/pickup/bookings')
      .set('Authorization', `Bearer ${budiToken}`)
      .send({ prescriptionId: readyRx2Id, slotId: farSlotId })
      .expect(201);

    expect(db.state.pickupSlots.find((s) => s.id === farSlotId)!.booked).toBe(1);

    const cancelOk = await request(app.getHttpServer())
      .post(`/pickup/bookings/${bookedFar.body.id}/cancel`)
      .set('Authorization', `Bearer ${budiToken}`)
      .send({ reason: 'Rescheduling pickup' })
      .expect(200);
    expect(cancelOk.body.status).toBe('CANCELLED');
    expect(db.state.pickupSlots.find((s) => s.id === farSlotId)!.booked).toBe(0);
  });
});
