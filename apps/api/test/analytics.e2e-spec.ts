import { type INestApplication } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import mongoose, { type Model } from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DEMO_PASSWORD_PLAINTEXT, DEMO_SENSOR_KEYS } from '../prisma/seed-data';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { PrismaService } from '../src/database/prisma.service';
import {
  ExcursionEvent,
  type ExcursionEventDocument,
} from '../src/database/schemas/excursion-event.schema';
import {
  TemperatureLog,
  type TemperatureLogDocument,
} from '../src/database/schemas/temperature-log.schema';
import { createInMemoryInventoryDb } from './helpers/in-memory-inventory-db';

describe('Phase 7 Admin Analytics Dashboard (e2e)', () => {
  const testMongoUri =
    process.env.MONGODB_PHASE7_TEST_URI ?? 'mongodb://127.0.0.1:27017/flowfarmaa_phase7_test';

  let app: INestApplication;
  let db: ReturnType<typeof createInMemoryInventoryDb>;
  let temperatureLogModel: Model<TemperatureLogDocument>;
  let excursionEventModel: Model<ExcursionEventDocument>;

  let adminAToken: string;
  let pharmA1Token: string;
  let doctorToken: string;

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.DATABASE_URL = 'postgresql://flowfarmaa:flowfarmaa@localhost:5432/flowfarmaa_test';
    process.env.MONGODB_URI = testMongoUri;
    process.env.JWT_ACCESS_SECRET = 'test-only-flowfarmaa-jwt-access-secret-minimum-32-chars';

    db = createInMemoryInventoryDb(new Date());

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(db.prisma)
      .compile();

    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();

    temperatureLogModel = app.get<Model<TemperatureLogDocument>>(
      getModelToken(TemperatureLog.name),
    );
    excursionEventModel = app.get<Model<ExcursionEventDocument>>(
      getModelToken(ExcursionEvent.name),
    );
    await Promise.all([temperatureLogModel.deleteMany({}), excursionEventModel.deleteMany({})]);

    const login = async (email: string): Promise<string> => {
      const res = await request(app.getHttpServer())
        .post('/auth/login')
        .send({ email, password: DEMO_PASSWORD_PLAINTEXT })
        .expect(200);
      return res.body.accessToken as string;
    };

    [adminAToken, pharmA1Token, doctorToken] = await Promise.all([
      login('admin.depota@flowfarmaa.test'),
      login('pharmacist1.depota@flowfarmaa.test'),
      login('doctor.andi@flowfarmaa.test'),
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

  it('rejects non-admin roles and returns full SQL + MongoDB analytics for PHARMACY_ADMIN', async () => {
    const server = app.getHttpServer();

    await request(server)
      .get('/analytics/dashboard')
      .set('Authorization', `Bearer ${pharmA1Token}`)
      .expect(403);

    const depotAId = db.state.pharmacies[0]!.id;
    const budi = db.state.patients.find((p) => p.medicalRecordNumber === 'MRN-2026-0001')!;
    const metformina = db.state.drugs.find((d) => d.sku === 'FF-STD-013')!;

    // Create & complete a prescription workflow so dispensed metrics & waiting times exist
    const rxRes = await request(server)
      .post('/prescriptions')
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({
        pharmacyId: depotAId,
        patientId: budi.id,
        isCompounded: false,
        items: [
          {
            drugId: metformina.id,
            dose: '500 mg',
            frequency: '2x daily',
            quantity: 10,
            instructions: 'Take with meals',
          },
        ],
      })
      .expect(201);

    const rxId = rxRes.body.id as string;
    await request(server)
      .post(`/prescriptions/${rxId}/verify`)
      .set('Authorization', `Bearer ${pharmA1Token}`)
      .send({})
      .expect(200);
    await request(server)
      .post(`/prescriptions/${rxId}/prepare`)
      .set('Authorization', `Bearer ${pharmA1Token}`)
      .expect(200);
    await request(server)
      .post(`/prescriptions/${rxId}/ready`)
      .set('Authorization', `Bearer ${pharmA1Token}`)
      .expect(200);
    await request(server)
      .post(`/prescriptions/${rxId}/dispense`)
      .set('Authorization', `Bearer ${pharmA1Token}`)
      .expect(200);

    // Stream recent cold-chain readings for FRIDGE-A1 so MongoDB aggregation pipeline returns buckets
    const now = new Date();
    await request(server)
      .post('/cold-chain/readings')
      .set('x-sensor-key', DEMO_SENSOR_KEYS.FRIDGE_A1)
      .send({
        readings: [
          {
            temperatureCelsius: 4.5,
            recordedAt: new Date(now.getTime() - 20 * 60_000).toISOString(),
          },
          {
            temperatureCelsius: 5.5,
            recordedAt: new Date(now.getTime() - 10 * 60_000).toISOString(),
          },
        ],
      })
      .expect(201);

    const fridgeA1 = db.state.refrigerators.find((r) => r.code === 'FRIDGE-A1')!;

    const analyticsRes = await request(server)
      .get(`/analytics/dashboard?days=14&refrigeratorId=${fridgeA1.id}`)
      .set('Authorization', `Bearer ${adminAToken}`)
      .expect(200);

    const body = analyticsRes.body;
    expect(body.pharmacyId).toBe(depotAId);
    expect(body.waitingTime.nonCompoundedTargetMinutes).toBe(30);
    expect(body.waitingTime.compoundedTargetMinutes).toBe(60);
    expect(body.waitingTime.overallAvgMinutes).not.toBeNull();
    expect(body.waitingTime.overallP90Minutes).not.toBeNull();
    expect(body.waitingTime.daily.length).toBeGreaterThanOrEqual(1);

    expect(body.prescriptionsByStatus).toEqual(
      expect.arrayContaining([expect.objectContaining({ status: 'DISPENSED', count: 1 })]),
    );
    expect(body.topDispensedDrugs[0]).toMatchObject({
      drugId: metformina.id,
      totalUnitsDispensed: 10,
    });
    expect(body.stockAlerts.length).toBeGreaterThanOrEqual(1);
    expect(body.nearExpiry.batches.length).toBeGreaterThanOrEqual(1);
    expect(body.nearExpiry.totalEstimatedValueAtRisk).toBeGreaterThan(0);

    expect(body.pickupMetrics.totalCapacity).toBeGreaterThan(0);
    expect(body.coldChainTimeline.refrigeratorCode).toBe('FRIDGE-A1');
    expect(body.coldChainTimeline.minSafeCelsius).toBe(2);
    expect(body.coldChainTimeline.maxSafeCelsius).toBe(8);
    expect(body.coldChainTimeline.points.length).toBeGreaterThanOrEqual(1);
  });
});
