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
import { createInMemoryInventoryDb } from './helpers/in-memory-inventory-db';

describe('Phase 3 Drugs & Inventory API (e2e)', () => {
  const testMongoUri =
    process.env.MONGODB_PHASE3_TEST_URI ?? 'mongodb://127.0.0.1:27017/flowfarmaa_phase3_test';

  let app: INestApplication;
  let auditLogModel: Model<AuditLogDocument>;
  let db: ReturnType<typeof createInMemoryInventoryDb>;

  let adminAToken: string;
  let pharmAToken: string;
  let pharmBToken: string;
  let doctorToken: string;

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
    await auditLogModel.deleteMany({});

    const login = async (email: string): Promise<string> => {
      const res = await request(app.getHttpServer())
        .post('/auth/login')
        .send({ email, password: DEMO_PASSWORD_PLAINTEXT })
        .expect(200);
      return res.body.accessToken as string;
    };

    adminAToken = await login('admin.depota@flowfarmaa.test');
    pharmAToken = await login('pharmacist1.depota@flowfarmaa.test');
    pharmBToken = await login('pharmacist1.depotb@flowfarmaa.test');
    doctorToken = await login('doctor.andi@flowfarmaa.test');
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
    const conn = await mongoose.createConnection(testMongoUri).asPromise();
    await conn.dropDatabase();
    await conn.close();
  });

  it('allows PHARMACY_ADMIN to CRUD drugs while restricting PHARMACIST and DOCTOR to reads', async () => {
    // Pharmacist cannot create drugs
    await request(app.getHttpServer())
      .post('/drugs')
      .set('Authorization', `Bearer ${pharmAToken}`)
      .send({
        sku: 'FF-NEW-001',
        genericName: 'Loratadina',
        form: 'TABLET',
        strength: '10 mg',
        drugClass: 'ANTIHISTAMINE',
      })
      .expect(403);

    // Doctor can list drugs
    const listRes = await request(app.getHttpServer())
      .get('/drugs?search=Insulin&page=1&limit=10')
      .set('Authorization', `Bearer ${doctorToken}`)
      .expect(200);
    expect(listRes.body.items.length).toBeGreaterThanOrEqual(2);

    // Admin creates, updates, and deactivates a drug
    const createRes = await request(app.getHttpServer())
      .post('/drugs')
      .set('Authorization', `Bearer ${adminAToken}`)
      .send({
        sku: 'FF-NEW-001',
        genericName: 'Loratadina',
        form: 'TABLET',
        strength: '10 mg',
        unit: 'tablet',
        drugClass: 'ANTIHISTAMINE',
        reorderLevel: 30,
        unitPrice: 1250,
      })
      .expect(201);

    const drugId = createRes.body.id as string;
    expect(createRes.body.sku).toBe('FF-NEW-001');

    const updateRes = await request(app.getHttpServer())
      .patch(`/drugs/${drugId}`)
      .set('Authorization', `Bearer ${adminAToken}`)
      .send({ reorderLevel: 45 })
      .expect(200);
    expect(updateRes.body.reorderLevel).toBe(45);

    const deactivateRes = await request(app.getHttpServer())
      .delete(`/drugs/${drugId}`)
      .set('Authorization', `Bearer ${adminAToken}`)
      .expect(200);
    expect(deactivateRes.body.isActive).toBe(false);
  });

  it('creates a batch with RECEIVE ledger entry and enforces Rule 15 cold-chain refrigerator storage', async () => {
    const depotAId = db.state.pharmacies[0].id;
    const ambientLoc = db.state.storageLocations.find(
      (l) => l.pharmacyId === depotAId && l.locationType === 'AMBIENT_SHELF',
    )!;
    const fridgeLoc = db.state.storageLocations.find(
      (l) => l.pharmacyId === depotAId && l.locationType === 'REFRIGERATOR',
    )!;
    const fridgeA1 = db.state.refrigerators.find((r) => r.storageLocationId === fridgeLoc.id)!;
    const coldDrug = db.state.drugs.find((d) => d.requiresColdChain)!;
    const stdDrug = db.state.drugs.find((d) => d.sku === 'FF-STD-007')!;

    // Cold-chain drug placed on ambient shelf -> rejected (400 COLD_CHAIN_STORAGE_REQUIRED)
    const badColdRes = await request(app.getHttpServer())
      .post('/inventory/batches')
      .set('Authorization', `Bearer ${adminAToken}`)
      .send({
        drugId: coldDrug.id,
        storageLocationId: ambientLoc.id,
        batchNumber: 'COLD-BAD-01',
        expiryDate: '2028-01-15',
        initialQuantity: 20,
      })
      .expect(400);
    expect(badColdRes.body.error.code).toBe('COLD_CHAIN_STORAGE_REQUIRED');

    // Cold-chain drug properly placed in FRIDGE-A1 -> succeeds with initial RECEIVE ledger entry
    const goodColdRes = await request(app.getHttpServer())
      .post('/inventory/batches')
      .set('Authorization', `Bearer ${adminAToken}`)
      .send({
        drugId: coldDrug.id,
        storageLocationId: fridgeLoc.id,
        refrigeratorId: fridgeA1.id,
        batchNumber: 'COLD-OK-01',
        expiryDate: '2028-01-15',
        initialQuantity: 25,
        receiveReason: 'Cold-chain supplier delivery',
      })
      .expect(201);

    const batchId = goodColdRes.body.id as string;
    expect(goodColdRes.body.quantityOnHand).toBe(25);
    expect(goodColdRes.body.availableQuantity).toBe(25);

    // Pharmacist from Depot B cannot view Depot A batch
    await request(app.getHttpServer())
      .get(`/inventory/batches/${batchId}`)
      .set('Authorization', `Bearer ${pharmBToken}`)
      .expect(403);

    // Pharmacist in Depot A receives +15 more units
    const receiveRes = await request(app.getHttpServer())
      .post(`/inventory/batches/${batchId}/receive`)
      .set('Authorization', `Bearer ${pharmAToken}`)
      .send({ quantity: 15, reason: 'Restock shipment' })
      .expect(201);
    expect(receiveRes.body.quantityOnHand).toBe(40);

    // Admin adjusts -5 units (stock opname)
    const adjustRes = await request(app.getHttpServer())
      .post(`/inventory/batches/${batchId}/adjust`)
      .set('Authorization', `Bearer ${adminAToken}`)
      .send({ delta: -5, reason: 'Opname count discrepancy' })
      .expect(201);
    expect(adjustRes.body.quantityOnHand).toBe(35);

    // Admin creates an ambient batch, then discards it
    const tempAmbientRes = await request(app.getHttpServer())
      .post('/inventory/batches')
      .set('Authorization', `Bearer ${adminAToken}`)
      .send({
        drugId: stdDrug.id,
        storageLocationId: ambientLoc.id,
        batchNumber: 'AMB-DISC-01',
        expiryDate: '2028-06-01',
        initialQuantity: 10,
      })
      .expect(201);

    const discardRes = await request(app.getHttpServer())
      .post(`/inventory/batches/${tempAmbientRes.body.id}/discard`)
      .set('Authorization', `Bearer ${adminAToken}`)
      .send({ reason: 'Water-damaged outer carton' })
      .expect(201);
    expect(discardRes.body.quantityOnHand).toBe(0);
    expect(discardRes.body.status).toBe('DEPLETED');

    // Filtered ledger query confirms RECEIVE, ADJUST entries exist for batchId
    const ledgerRes = await request(app.getHttpServer())
      .get(`/inventory/ledger?batchId=${batchId}&page=1&limit=10`)
      .set('Authorization', `Bearer ${pharmAToken}`)
      .expect(200);
    expect(ledgerRes.body.items).toHaveLength(3);
    expect(
      ledgerRes.body.items.map((i: { movementType: string }) => i.movementType).sort(),
    ).toEqual(['ADJUST', 'RECEIVE', 'RECEIVE']);

    // Low-stock overview filter works
    const overviewRes = await request(app.getHttpServer())
      .get('/inventory/overview?lowStockOnly=true&page=1&limit=20')
      .set('Authorization', `Bearer ${pharmAToken}`)
      .expect(200);
    expect(overviewRes.body.items.length).toBeGreaterThanOrEqual(2);
    expect(overviewRes.body.items.every((i: { isLowStock: boolean }) => i.isLowStock)).toBe(true);

    // Audit log recorded stock adjustment in MongoDB
    const adjustAudit = await auditLogModel
      .findOne({ action: 'STOCK_ADJUSTED', entityId: batchId })
      .lean();
    expect(adjustAudit).not.toBeNull();
  });
});
