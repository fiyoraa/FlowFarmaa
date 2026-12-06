import { type INestApplication } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import mongoose, { type Model } from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runSimulationTick } from '../../../scripts/simulate-sensors';
import { DEMO_PASSWORD_PLAINTEXT, DEMO_SENSOR_KEYS } from '../prisma/seed-data';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { PrismaService } from '../src/database/prisma.service';
import { AuditLog, type AuditLogDocument } from '../src/database/schemas/audit-log.schema';
import {
  ExcursionEvent,
  type ExcursionEventDocument,
} from '../src/database/schemas/excursion-event.schema';
import {
  TemperatureLog,
  type TemperatureLogDocument,
} from '../src/database/schemas/temperature-log.schema';
import { createInMemoryInventoryDb } from './helpers/in-memory-inventory-db';

describe('Phase 5 Cold-Chain Monitoring & Cross-Database Excursion Reaction (e2e)', () => {
  const testMongoUri =
    process.env.MONGODB_PHASE5_TEST_URI ?? 'mongodb://127.0.0.1:27017/flowfarmaa_phase5_test';

  let app: INestApplication;
  let baseUrl: string;
  let db: ReturnType<typeof createInMemoryInventoryDb>;
  let auditLogModel: Model<AuditLogDocument>;
  let temperatureLogModel: Model<TemperatureLogDocument>;
  let excursionEventModel: Model<ExcursionEventDocument>;

  let adminAToken: string;
  let pharmA1Token: string;
  let pharmB1Token: string;
  let doctorToken: string;
  let budiToken: string;
  let nadiaToken: string;

  let rxReallocatedId: string;
  let rxNeedsAttentionId: string;
  let rxNeedsAttentionBookingId: string;
  let activeExcursionId: string;
  let quarantinedBatchIds: string[] = [];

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

    await app.listen(0, '127.0.0.1');
    baseUrl = (await app.getUrl()).replace('[::1]', '127.0.0.1');

    auditLogModel = app.get<Model<AuditLogDocument>>(getModelToken(AuditLog.name));
    temperatureLogModel = app.get<Model<TemperatureLogDocument>>(
      getModelToken(TemperatureLog.name),
    );
    excursionEventModel = app.get<Model<ExcursionEventDocument>>(
      getModelToken(ExcursionEvent.name),
    );

    await Promise.all([
      auditLogModel.deleteMany({}),
      temperatureLogModel.deleteMany({}),
      excursionEventModel.deleteMany({}),
    ]);

    const login = async (email: string): Promise<string> => {
      const res = await request(app.getHttpServer())
        .post('/auth/login')
        .send({ email, password: DEMO_PASSWORD_PLAINTEXT })
        .expect(200);
      return res.body.accessToken as string;
    };

    [adminAToken, pharmA1Token, pharmB1Token, doctorToken, budiToken, nadiaToken] =
      await Promise.all([
        login('admin.depota@flowfarmaa.test'),
        login('pharmacist1.depota@flowfarmaa.test'),
        login('pharmacist1.depotb@flowfarmaa.test'),
        login('doctor.andi@flowfarmaa.test'),
        login('patient.budi@flowfarmaa.test'),
        login('patient.nadia@flowfarmaa.test'),
      ]);
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
    const conn = await mongoose.createConnection(testMongoUri).asPromise();
    await conn.dropDatabase();
    await conn.close();
  });

  it('rejects missing or invalid x-sensor-key and accepts valid sensor readings without triggering on <= 30 min spike', async () => {
    const server = app.getHttpServer();

    const missingRes = await request(server)
      .post('/cold-chain/readings')
      .send({ temperatureCelsius: 5.0 })
      .expect(401);
    expect(missingRes.body.error.code).toBe('INVALID_SENSOR_KEY');

    const badRes = await request(server)
      .post('/cold-chain/readings')
      .set('x-sensor-key', 'wrong_sensor_key')
      .send({ temperatureCelsius: 5.0 })
      .expect(401);
    expect(badRes.body.error.code).toBe('INVALID_SENSOR_KEY');

    const fridgeA1 = db.state.refrigerators.find((r) => r.code === 'FRIDGE-A1')!;
    const t0 = new Date('2026-12-07T01:00:00.000Z');
    const t1 = new Date(t0.getTime() + 15 * 60_000);
    const t2 = new Date(t0.getTime() + 30 * 60_000);

    // 15m safe then 15m warm -> only 15m continuous out-of-range (< 30 min threshold)
    const ingestRes = await request(server)
      .post('/cold-chain/readings')
      .set('x-sensor-key', DEMO_SENSOR_KEYS.FRIDGE_A1)
      .send({
        readings: [
          { temperatureCelsius: 5.2, recordedAt: t0.toISOString() },
          { temperatureCelsius: 9.8, recordedAt: t1.toISOString() },
          { temperatureCelsius: 10.1, recordedAt: t2.toISOString() },
        ],
      })
      .expect(201);

    expect(ingestRes.body.ingestedCount).toBe(3);
    expect(ingestRes.body.excursionTriggered).toBe(false);
    expect(ingestRes.body.continuousOutOfRangeMinutes).toBe(15);

    const readingsRes = await request(server)
      .get(`/cold-chain/refrigerators/${fridgeA1.id}/readings`)
      .set('Authorization', `Bearer ${pharmA1Token}`)
      .expect(200);
    expect(readingsRes.body).toHaveLength(3);

    // Depot B pharmacist cannot view Depot A refrigerator readings
    await request(server)
      .get(`/cold-chain/refrigerators/${fridgeA1.id}/readings`)
      .set('Authorization', `Bearer ${pharmB1Token}`)
      .expect(403);

    // Return fridge A1 back to safe temp so streak resets cleanly before failure test
    await request(server)
      .post('/cold-chain/readings')
      .set('x-sensor-key', DEMO_SENSOR_KEYS.FRIDGE_A1)
      .send({
        temperatureCelsius: 4.8,
        recordedAt: new Date(t2.getTime() + 5 * 60_000).toISOString(),
      })
      .expect(201);
  });

  it('triggers excursion via simulate-sensors --fail, quarantines FRIDGE-A1, re-allocates FEFO stock, marks unfulfillable Rx NEEDS_ATTENTION + booking AT_RISK, and creates notifications', async () => {
    const server = app.getHttpServer();
    const depotAId = db.state.pharmacies[0]!.id;
    const budi = db.state.patients.find((p) => p.medicalRecordNumber === 'MRN-2026-0001')!;
    const nadia = db.state.patients.find((p) => p.medicalRecordNumber === 'MRN-2026-0002')!;
    const insulinDrug = db.state.drugs.find((d) => d.sku === 'FF-COLD-001')!;
    const biologicDrug = db.state.drugs.find((d) => d.sku === 'FF-COLD-003')!;

    // 1. Rx1 for Nadia: Insulin Glargina-F (reserved in FRIDGE-A1, backup exists in FRIDGE-A2)
    const rx1Create = await request(server)
      .post('/prescriptions')
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({
        pharmacyId: depotAId,
        patientId: nadia.id,
        isCompounded: false,
        items: [
          {
            drugId: insulinDrug.id,
            dose: '10 IU',
            frequency: '1x1 nocte',
            quantity: 4,
            instructions: 'Inject subcutaneously at bedtime',
          },
        ],
      })
      .expect(201);
    rxReallocatedId = rx1Create.body.id as string;

    await request(server)
      .post(`/prescriptions/${rxReallocatedId}/verify`)
      .set('Authorization', `Bearer ${pharmA1Token}`)
      .send({})
      .expect(200);

    // 2. Rx2 for Budi: Adalimumab-F (reserved in FRIDGE-A1, NO backup in FRIDGE-A2) -> READY + PickupBooking
    const rx2Create = await request(server)
      .post('/prescriptions')
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({
        pharmacyId: depotAId,
        patientId: budi.id,
        isCompounded: false,
        items: [
          {
            drugId: biologicDrug.id,
            dose: '40 mg',
            frequency: 'Every 2 weeks',
            quantity: 2,
            instructions: 'Keep refrigerated at 2-8C before injection',
          },
        ],
      })
      .expect(201);
    rxNeedsAttentionId = rx2Create.body.id as string;

    await request(server)
      .post(`/prescriptions/${rxNeedsAttentionId}/verify`)
      .set('Authorization', `Bearer ${pharmA1Token}`)
      .send({})
      .expect(200);
    await request(server)
      .post(`/prescriptions/${rxNeedsAttentionId}/prepare`)
      .set('Authorization', `Bearer ${pharmA1Token}`)
      .expect(200);
    await request(server)
      .post(`/prescriptions/${rxNeedsAttentionId}/ready`)
      .set('Authorization', `Bearer ${pharmA1Token}`)
      .expect(200);

    // Pick a far-future seeded pickup slot in Depot A so booking passes cutoff validation
    const depotACounterIds = new Set(
      db.state.pickupCounters.filter((c) => c.pharmacyId === depotAId).map((c) => c.id),
    );
    const futureSlot = db.state.pickupSlots
      .filter((s) => depotACounterIds.has(s.counterId) && s.capacity - s.booked > 0)
      .sort((a, b) => b.startTime.getTime() - a.startTime.getTime())[0]!;

    const bookingRes = await request(server)
      .post('/pickup/bookings')
      .set('Authorization', `Bearer ${budiToken}`)
      .send({
        prescriptionId: rxNeedsAttentionId,
        slotId: futureSlot.id,
      })
      .expect(201);
    rxNeedsAttentionBookingId = bookingRes.body.id as string;
    expect(bookingRes.body.isAtRisk).toBe(false);

    // 3. Trigger FRIDGE-A1 excursion using scripts/simulate-sensors.ts helper (--fail FRIDGE-A1)
    const tickResults = await runSimulationTick({
      apiUrl: baseUrl,
      failCode: 'FRIDGE-A1',
      now: new Date('2026-12-07T03:00:00.000Z'),
    });

    const fridgeA1Result = tickResults.find((r) => r.refrigeratorCode === 'FRIDGE-A1')!;
    expect(fridgeA1Result.ok).toBe(true);
    const body = fridgeA1Result.responseBody as {
      excursionTriggered: boolean;
      activeExcursionId: string;
      quarantinedBatchCount: number;
      reallocatedReservationCount: number;
      needsAttentionPrescriptionCount: number;
    };

    expect(body.excursionTriggered).toBe(true);
    expect(body.activeExcursionId).toBeTruthy();
    expect(body.quarantinedBatchCount).toBe(3); // FF-COLD-001, FF-COLD-002, FF-COLD-003 in FRIDGE-A1
    expect(body.reallocatedReservationCount).toBe(1); // Rx1 re-allocated to FRIDGE-A2
    expect(body.needsAttentionPrescriptionCount).toBe(1); // Rx2 has no backup

    activeExcursionId = body.activeExcursionId;

    const fridgeA1 = db.state.refrigerators.find((r) => r.code === 'FRIDGE-A1')!;
    const fridgeA2 = db.state.refrigerators.find((r) => r.code === 'FRIDGE-A2')!;

    const a1Batches = db.state.batches.filter((b) => b.refrigeratorId === fridgeA1.id);
    quarantinedBatchIds = a1Batches.map((b) => b.id);
    expect(a1Batches.every((b) => b.status === 'QUARANTINED')).toBe(true);
    expect(a1Batches.every((b) => b.quantityReserved === 0)).toBe(true);

    const a2Insulin = db.state.batches.find(
      (b) => b.refrigeratorId === fridgeA2.id && b.drugId === insulinDrug.id,
    )!;
    expect(a2Insulin.status).toBe('AVAILABLE');
    expect(a2Insulin.quantityReserved).toBe(4);

    // Verify Rx1 stayed VERIFIED with reservation moved to FRIDGE-A2
    const rx1Detail = await request(server)
      .get(`/prescriptions/${rxReallocatedId}`)
      .set('Authorization', `Bearer ${pharmA1Token}`)
      .expect(200);
    expect(rx1Detail.body.status).toBe('VERIFIED');
    const rx1ActiveRes = rx1Detail.body.items[0].reservations.find(
      (r: { status: string }) => r.status === 'ACTIVE',
    );
    expect(rx1ActiveRes.batchId).toBe(a2Insulin.id);

    // Verify Rx2 transitioned to NEEDS_ATTENTION and Budi's pickup booking became AT_RISK
    const rx2Detail = await request(server)
      .get(`/prescriptions/${rxNeedsAttentionId}`)
      .set('Authorization', `Bearer ${pharmA1Token}`)
      .expect(200);
    expect(rx2Detail.body.status).toBe('NEEDS_ATTENTION');

    const bookingAfter = db.state.pickupBookings.find((b) => b.id === rxNeedsAttentionBookingId)!;
    expect(bookingAfter.isAtRisk).toBe(true);

    // Verify stock ledger invariant & excursionEventId stamp
    for (const batch of db.state.batches) {
      const entries = db.state.stockLedgers.filter((l) => l.batchId === batch.id);
      const sumOnHand = entries.reduce((acc, e) => acc + e.onHandDelta, 0);
      const sumReserved = entries.reduce((acc, e) => acc + e.reservedDelta, 0);
      expect(batch.quantityOnHand).toBe(sumOnHand);
      expect(batch.quantityReserved).toBe(sumReserved);
    }
    const excursionLedgerEntries = db.state.stockLedgers.filter(
      (l) => l.excursionEventId === activeExcursionId,
    );
    expect(excursionLedgerEntries.length).toBeGreaterThanOrEqual(3); // 2 releases + 1 re-allocate reserve

    // Verify in-app notifications via HTTP endpoints (Pharmacist + Budi patient)
    const pharmNotifs = await request(server)
      .get('/notifications')
      .set('Authorization', `Bearer ${pharmA1Token}`)
      .expect(200);
    expect(
      pharmNotifs.body.items.some((n: { type: string }) => n.type === 'COLD_CHAIN_EXCURSION'),
    ).toBe(true);
    expect(pharmNotifs.body.unreadCount).toBeGreaterThanOrEqual(1);

    const budiNotifs = await request(server)
      .get('/notifications?isRead=false')
      .set('Authorization', `Bearer ${budiToken}`)
      .expect(200);
    const budiTypes = budiNotifs.body.items.map((n: { type: string }) => n.type);
    expect(budiTypes).toContain('PRESCRIPTION_NEEDS_ATTENTION');
    expect(budiTypes).toContain('PICKUP_AT_RISK');

    // Nadia cannot mark Budi's notification read
    const budiNotifId = budiNotifs.body.items[0].id as string;
    await request(server)
      .patch(`/notifications/${budiNotifId}/read`)
      .set('Authorization', `Bearer ${nadiaToken}`)
      .expect(403);

    // Budi marks one read, then marks all read
    const readOne = await request(server)
      .patch(`/notifications/${budiNotifId}/read`)
      .set('Authorization', `Bearer ${budiToken}`)
      .expect(200);
    expect(readOne.body.isRead).toBe(true);

    await request(server)
      .post('/notifications/read-all')
      .set('Authorization', `Bearer ${budiToken}`)
      .expect(201);

    const budiAfterReadAll = await request(server)
      .get('/notifications')
      .set('Authorization', `Bearer ${budiToken}`)
      .expect(200);
    expect(budiAfterReadAll.body.unreadCount).toBe(0);

    // Verify MongoDB audit log
    const auditEntry = await auditLogModel
      .findOne({ action: 'COLD_CHAIN_EXCURSION_TRIGGERED', entityId: activeExcursionId })
      .lean();
    expect(auditEntry).toBeTruthy();
  });

  it('remains idempotent under duplicate/concurrent out-of-range readings while an excursion is ACTIVE', async () => {
    const server = app.getHttpServer();

    const concurrent = await Promise.all(
      [13.4, 14.2, 12.9].map((temp, idx) =>
        request(server)
          .post('/cold-chain/readings')
          .set('x-sensor-key', DEMO_SENSOR_KEYS.FRIDGE_A1)
          .send({
            temperatureCelsius: temp,
            recordedAt: new Date(
              new Date('2026-12-07T03:05:00.000Z').getTime() + idx * 60_000,
            ).toISOString(),
          }),
      ),
    );

    for (const res of concurrent) {
      expect(res.status).toBe(201);
      expect(res.body.excursionTriggered).toBe(false);
      expect(res.body.activeExcursionId).toBe(activeExcursionId);
    }

    const activeCount = await excursionEventModel.countDocuments({
      status: 'ACTIVE',
    });
    expect(activeCount).toBe(1);

    const excursion = await excursionEventModel.findById(activeExcursionId).lean();
    expect(excursion?.peakTemperatureCelsius).toBe(14.2);
  });

  it('allows PHARMACY_ADMIN to resolve quarantined batches (DISCARD and RELEASE), marks excursion RESOLVED, and lets pharmacist re-verify Rx2', async () => {
    const server = app.getHttpServer();
    const insulinDrug = db.state.drugs.find((d) => d.sku === 'FF-COLD-001')!;
    const biologicDrug = db.state.drugs.find((d) => d.sku === 'FF-COLD-003')!;

    const insulinBatchId = db.state.batches.find(
      (b) => quarantinedBatchIds.includes(b.id) && b.drugId === insulinDrug.id,
    )!.id;
    const biologicBatchId = db.state.batches.find(
      (b) => quarantinedBatchIds.includes(b.id) && b.drugId === biologicDrug.id,
    )!.id;
    const remainingBatchId = quarantinedBatchIds.find(
      (id) => id !== insulinBatchId && id !== biologicBatchId,
    )!;

    // PHARMACIST cannot resolve excursion batches
    await request(server)
      .post(`/cold-chain/excursions/${activeExcursionId}/batches/${insulinBatchId}/resolve`)
      .set('Authorization', `Bearer ${pharmA1Token}`)
      .send({ action: 'DISCARD', reason: 'Attempt by pharmacist' })
      .expect(403);

    // Admin discards insulin batch A1
    const discardRes = await request(server)
      .post(`/cold-chain/excursions/${activeExcursionId}/batches/${insulinBatchId}/resolve`)
      .set('Authorization', `Bearer ${adminAToken}`)
      .send({ action: 'DISCARD', reason: 'Exceeded 8C beyond stability window' })
      .expect(200);
    expect(discardRes.body.status).toBe('ACTIVE');

    const discardedBatch = db.state.batches.find((b) => b.id === insulinBatchId)!;
    expect(discardedBatch.status).toBe('DEPLETED');
    expect(discardedBatch.quantityOnHand).toBe(0);

    // Duplicate resolution on same batch returns 409
    const dupRes = await request(server)
      .post(`/cold-chain/excursions/${activeExcursionId}/batches/${insulinBatchId}/resolve`)
      .set('Authorization', `Bearer ${adminAToken}`)
      .send({ action: 'RELEASE', reason: 'Duplicate check' })
      .expect(409);
    expect(dupRes.body.error.code).toBe('BATCH_ALREADY_RESOLVED');

    // Admin releases remaining two batches -> excursion auto-transitions to RESOLVED
    await request(server)
      .post(`/cold-chain/excursions/${activeExcursionId}/batches/${remainingBatchId}/resolve`)
      .set('Authorization', `Bearer ${adminAToken}`)
      .send({ action: 'RELEASE', reason: 'Thermometer calibration verified unaffected' })
      .expect(200);

    const finalResolve = await request(server)
      .post(`/cold-chain/excursions/${activeExcursionId}/batches/${biologicBatchId}/resolve`)
      .set('Authorization', `Bearer ${adminAToken}`)
      .send({ action: 'RELEASE', reason: 'Stability allowance confirmed by QC' })
      .expect(200);

    expect(finalResolve.body.status).toBe('RESOLVED');
    expect(finalResolve.body.resolvedAt).toBeTruthy();
    expect(finalResolve.body.resolutions).toHaveLength(3);

    // Now pharmacist re-verifies Rx2 (NEEDS_ATTENTION -> VERIFIED), clearing isAtRisk on booking
    const reverifyRes = await request(server)
      .post(`/prescriptions/${rxNeedsAttentionId}/verify`)
      .set('Authorization', `Bearer ${pharmA1Token}`)
      .send({})
      .expect(200);

    expect(reverifyRes.body.prescription.status).toBe('VERIFIED');
    const bookingRecovered = db.state.pickupBookings.find(
      (b) => b.id === rxNeedsAttentionBookingId,
    )!;
    expect(bookingRecovered.isAtRisk).toBe(false);
  });

  it('allows PHARMACY_ADMIN to provision a new refrigerator and immediately ingest readings with its returned sensor key', async () => {
    const server = app.getHttpServer();

    const createRes = await request(server)
      .post('/cold-chain/refrigerators')
      .set('Authorization', `Bearer ${adminAToken}`)
      .send({
        code: 'FRIDGE-A3',
        name: 'Depot A Oncology Biologics Fridge',
        minTempCelsius: 2.0,
        maxTempCelsius: 8.0,
        maxExcursionMinutes: 20,
      })
      .expect(201);

    expect(createRes.body.refrigerator.code).toBe('FRIDGE-A3');
    expect(createRes.body.rawSensorApiKey).toMatch(/^ff_sensor_/);

    const ingestNew = await request(server)
      .post('/cold-chain/readings')
      .set('x-sensor-key', createRes.body.rawSensorApiKey as string)
      .send({ temperatureCelsius: 4.9 })
      .expect(201);
    expect(ingestNew.body.refrigeratorCode).toBe('FRIDGE-A3');
    expect(ingestNew.body.excursionTriggered).toBe(false);

    const listRes = await request(server)
      .get('/cold-chain/refrigerators')
      .set('Authorization', `Bearer ${pharmA1Token}`)
      .expect(200);
    expect(listRes.body.some((r: { code: string }) => r.code === 'FRIDGE-A3')).toBe(true);
  });
});
