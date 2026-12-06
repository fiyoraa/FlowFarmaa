import { type INestApplication } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import type { PrescriptionStatus, UserRole } from '@prisma/client';
import mongoose, { type Model } from 'mongoose';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildSeedDataset, DEMO_PASSWORD_PLAINTEXT } from '../prisma/seed-data';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { JwtTokenService } from '../src/auth/jwt-token.service';
import { PrismaService } from '../src/database/prisma.service';
import { AuditLog, type AuditLogDocument } from '../src/database/schemas/audit-log.schema';

interface InMemoryUser {
  id: string;
  email: string;
  passwordHash: string;
  fullName: string;
  role: UserRole;
  pharmacyId: string | null;
  licenseNumber: string | null;
  isActive: boolean;
}

interface InMemoryPatient {
  id: string;
  userId: string | null;
  medicalRecordNumber: string;
  fullName: string;
  dateOfBirth: Date;
}

interface InMemoryRefreshToken {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: Date;
  revokedAt: Date | null;
  replacedByTokenHash: string | null;
}

interface InMemoryPrescription {
  id: string;
  prescriptionNumber: string;
  pharmacyId: string;
  patientId: string;
  doctorId: string;
  status: PrescriptionStatus;
  isCompounded: boolean;
  submittedAt: Date;
  expiresAt: Date;
  items: Array<{
    id: string;
    drugId: string;
    dose: string;
    frequency: string;
    quantity: number;
    instructions: string;
  }>;
}

function createInMemoryPrismaFake() {
  const seed = buildSeedDataset(new Date('2026-12-07T00:00:00.000Z'));

  const pharmacies = seed.pharmacies.map((p) => ({ ...p, isActive: true }));
  const users: InMemoryUser[] = seed.users.map((u) => ({ ...u, isActive: true }));
  const patients: InMemoryPatient[] = seed.patients.map((p) => ({
    id: p.id,
    userId: p.userId,
    medicalRecordNumber: p.medicalRecordNumber,
    fullName: p.fullName,
    dateOfBirth: p.dateOfBirth,
  }));
  const refreshTokens: InMemoryRefreshToken[] = [];

  const budi = patients[0];
  const nadia = patients[1];
  const docAndi = users.find((u) => u.email === 'doctor.andi@flowfarmaa.test')!;
  const depotA = pharmacies[0];
  const depotB = pharmacies[1];

  const prescriptions: InMemoryPrescription[] = [
    {
      id: '20000000-0000-4000-8000-000000000001',
      prescriptionNumber: 'RX-2026-0001',
      pharmacyId: depotA.id,
      patientId: budi.id,
      doctorId: docAndi.id,
      status: 'SUBMITTED',
      isCompounded: false,
      submittedAt: new Date('2026-12-07T01:00:00.000Z'),
      expiresAt: new Date('2026-12-10T01:00:00.000Z'),
      items: [
        {
          id: '21000000-0000-4000-8000-000000000001',
          drugId: seed.drugs[7].id,
          dose: '500 mg',
          frequency: '3x daily',
          quantity: 15,
          instructions: 'Take after meals',
        },
      ],
    },
    {
      id: '20000000-0000-4000-8000-000000000002',
      prescriptionNumber: 'RX-2026-0002',
      pharmacyId: depotA.id,
      patientId: nadia.id,
      doctorId: docAndi.id,
      status: 'READY',
      isCompounded: false,
      submittedAt: new Date('2026-12-07T01:10:00.000Z'),
      expiresAt: new Date('2026-12-10T01:10:00.000Z'),
      items: [
        {
          id: '21000000-0000-4000-8000-000000000002',
          drugId: seed.drugs[13].id,
          dose: '500 mg',
          frequency: 'PRN',
          quantity: 10,
          instructions: 'Take for fever',
        },
      ],
    },
    {
      id: '20000000-0000-4000-8000-000000000003',
      prescriptionNumber: 'RX-2026-0003',
      pharmacyId: depotB.id,
      patientId: budi.id,
      doctorId: docAndi.id,
      status: 'VERIFIED',
      isCompounded: false,
      submittedAt: new Date('2026-12-07T01:20:00.000Z'),
      expiresAt: new Date('2026-12-10T01:20:00.000Z'),
      items: [],
    },
  ];

  const attachPatientProfile = (user: InMemoryUser) => {
    const patient = patients.find((p) => p.userId === user.id);
    return {
      ...user,
      patientProfile: patient
        ? { id: patient.id, medicalRecordNumber: patient.medicalRecordNumber }
        : null,
    };
  };

  const models = {
    user: {
      findUnique: async (args: { where: { id?: string; email?: string } }) => {
        const found = args.where.id
          ? users.find((u) => u.id === args.where.id)
          : users.find((u) => u.email === args.where.email);
        return found ? attachPatientProfile(found) : null;
      },
      create: async (args: { data: Omit<InMemoryUser, 'id' | 'isActive'> }) => {
        const created: InMemoryUser = {
          id: randomUUID(),
          isActive: true,
          ...args.data,
        };
        users.push(created);
        return created;
      },
    },

    patient: {
      findUnique: async (args: { where: { medicalRecordNumber?: string } }) => {
        return (
          patients.find((p) => p.medicalRecordNumber === args.where.medicalRecordNumber) ?? null
        );
      },
      update: async (args: { where: { id: string }; data: { userId: string | null } }) => {
        const patient = patients.find((p) => p.id === args.where.id);
        if (!patient) throw new Error('Patient not found');
        patient.userId = args.data.userId;
        return patient;
      },
    },

    refreshToken: {
      create: async (args: { data: { userId: string; tokenHash: string; expiresAt: Date } }) => {
        const token: InMemoryRefreshToken = {
          id: randomUUID(),
          userId: args.data.userId,
          tokenHash: args.data.tokenHash,
          expiresAt: args.data.expiresAt,
          revokedAt: null,
          replacedByTokenHash: null,
        };
        refreshTokens.push(token);
        return token;
      },
      findUnique: async (args: { where: { tokenHash: string } }) => {
        const token = refreshTokens.find((t) => t.tokenHash === args.where.tokenHash);
        if (!token) return null;
        const user = users.find((u) => u.id === token.userId);
        if (!user) return null;
        return {
          ...token,
          user: attachPatientProfile(user),
        };
      },
      update: async (args: {
        where: { id: string };
        data: { revokedAt?: Date; replacedByTokenHash?: string };
      }) => {
        const token = refreshTokens.find((t) => t.id === args.where.id);
        if (!token) throw new Error('RefreshToken not found');
        if (args.data.revokedAt !== undefined) token.revokedAt = args.data.revokedAt;
        if (args.data.replacedByTokenHash !== undefined) {
          token.replacedByTokenHash = args.data.replacedByTokenHash;
        }
        return token;
      },
      updateMany: async (args: {
        where: { userId: string; tokenHash?: string; revokedAt?: null };
        data: { revokedAt: Date };
      }) => {
        let count = 0;
        for (const token of refreshTokens) {
          if (
            token.userId === args.where.userId &&
            (args.where.tokenHash === undefined || token.tokenHash === args.where.tokenHash) &&
            (args.where.revokedAt === undefined || token.revokedAt === args.where.revokedAt)
          ) {
            token.revokedAt = args.data.revokedAt;
            count += 1;
          }
        }
        return { count };
      },
    },

    pharmacy: {
      findUnique: async (args: { where: { id: string } }) => {
        return pharmacies.find((p) => p.id === args.where.id) ?? null;
      },
    },

    prescription: {
      findUnique: async (args: { where: { id: string } }) => {
        const rx = prescriptions.find((p) => p.id === args.where.id);
        if (!rx) return null;
        const patient = patients.find((p) => p.id === rx.patientId);
        return {
          ...rx,
          patient: { userId: patient?.userId ?? null },
        };
      },
    },
  };

  const client = {
    ...models,
    $transaction: async <T>(fn: (tx: typeof models) => Promise<T>): Promise<T> => fn(models),
  };

  return { client, seed, prescriptions };
}

describe('Phase 2 Authentication, JWT Rotation, RBAC, & Scoping (e2e)', () => {
  const testMongoUri =
    process.env.MONGODB_PHASE2_TEST_URI ?? 'mongodb://127.0.0.1:27017/flowfarmaa_phase2_test';

  let app: INestApplication;
  let jwtTokenService: JwtTokenService;
  let auditLogModel: Model<AuditLogDocument>;
  let fakeDb: ReturnType<typeof createInMemoryPrismaFake>;

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.DATABASE_URL = 'postgresql://flowfarmaa:flowfarmaa@localhost:5432/flowfarmaa_test';
    process.env.MONGODB_URI = testMongoUri;
    process.env.JWT_ACCESS_SECRET = 'test-only-flowfarmaa-jwt-access-secret-minimum-32-chars';
    process.env.JWT_ACCESS_TTL_SECONDS = '900';
    process.env.REFRESH_TOKEN_TTL_DAYS = '7';
    process.env.AUTH_THROTTLE_TTL_MS = '60000';
    process.env.AUTH_THROTTLE_LIMIT = '10';

    fakeDb = createInMemoryPrismaFake();

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(fakeDb.client)
      .compile();

    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();

    jwtTokenService = app.get(JwtTokenService);
    auditLogModel = app.get<Model<AuditLogDocument>>(getModelToken(AuditLog.name));
    await auditLogModel.deleteMany({});
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
    const conn = await mongoose.createConnection(testMongoUri).asPromise();
    await conn.dropDatabase();
    await conn.close();
  });

  it('registers an unlinked PATIENT by MRN + DOB and blocks invalid DOB / duplicate MRN / extra fields', async () => {
    // Reject extra privileged field ("role")
    const forbiddenFieldRes = await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        email: 'hacker@flowfarmaa.test',
        password: 'StrongPassword123!',
        medicalRecordNumber: 'MRN-2026-0003',
        dateOfBirth: '1991-01-15',
        role: 'PHARMACY_ADMIN',
      })
      .expect(400);
    expect(forbiddenFieldRes.body.error.code).toBe('VALIDATION_ERROR');

    // Reject wrong DOB
    const wrongDobRes = await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        email: 'citra@flowfarmaa.test',
        password: 'StrongPassword123!',
        medicalRecordNumber: 'MRN-2026-0003',
        dateOfBirth: '1999-12-31',
      })
      .expect(400);
    expect(wrongDobRes.body.error.code).toBe('PATIENT_MATCH_FAILED');

    // Reject already-linked patient MRN-2026-0001
    const alreadyLinkedRes = await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        email: 'budi.new@flowfarmaa.test',
        password: 'StrongPassword123!',
        medicalRecordNumber: 'MRN-2026-0001',
        dateOfBirth: '1988-04-12',
      })
      .expect(409);
    expect(alreadyLinkedRes.body.error.code).toBe('PATIENT_ALREADY_REGISTERED');

    // Succeed for unlinked MRN-2026-0003 + matching DOB
    const registerRes = await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        email: 'citra@flowfarmaa.test',
        password: 'StrongPassword123!',
        medicalRecordNumber: 'MRN-2026-0003',
        dateOfBirth: '1991-01-15',
      })
      .expect(201);

    expect(registerRes.body.user.role).toBe('PATIENT');
    expect(registerRes.body.user.medicalRecordNumber).toBe('MRN-2026-0003');
    expect(registerRes.body.accessToken).toBeTypeOf('string');
    expect(registerRes.body.refreshToken).toBeTypeOf('string');
    expect(JSON.stringify(registerRes.body)).not.toContain('passwordHash');
    expect(JSON.stringify(registerRes.body)).not.toContain('tokenHash');
  });

  it('logs in successfully, returns GET /auth/me without passwordHash, and audits AUTH_LOGIN_SUCCESS', async () => {
    const loginRes = await request(app.getHttpServer())
      .post('/auth/login')
      .send({
        email: 'pharmacist1.depota@flowfarmaa.test',
        password: DEMO_PASSWORD_PLAINTEXT,
      })
      .expect(200);

    expect(loginRes.headers['x-content-type-options']).toBe('nosniff');
    expect(loginRes.body.user.role).toBe('PHARMACIST');
    expect(loginRes.body.user.pharmacyId).toBe(fakeDb.seed.pharmacies[0].id);
    expect(JSON.stringify(loginRes.body)).not.toContain('passwordHash');
    expect(JSON.stringify(loginRes.body)).not.toContain('tokenHash');

    const meRes = await request(app.getHttpServer())
      .get('/auth/me')
      .set('Authorization', `Bearer ${loginRes.body.accessToken}`)
      .expect(200);

    expect(meRes.body.email).toBe('pharmacist1.depota@flowfarmaa.test');
    expect(meRes.body.passwordHash).toBeUndefined();

    const auditEntry = await auditLogModel
      .findOne({ action: 'AUTH_LOGIN_SUCCESS', actorUserId: loginRes.body.user.id })
      .lean();
    expect(auditEntry).not.toBeNull();
  });

  it('rejects wrong password with 401 INVALID_CREDENTIALS and logs AUTH_LOGIN_FAILURE', async () => {
    const res = await request(app.getHttpServer())
      .post('/auth/login')
      .send({
        email: 'doctor.andi@flowfarmaa.test',
        password: 'WrongPassword123!',
      })
      .expect(401);

    expect(res.body.error.code).toBe('INVALID_CREDENTIALS');

    const auditEntry = await auditLogModel
      .findOne({ action: 'AUTH_LOGIN_FAILURE', 'metadata.email': 'doctor.andi@flowfarmaa.test' })
      .lean();
    expect(auditEntry).not.toBeNull();
    expect(JSON.stringify(auditEntry)).not.toContain('WrongPassword123!');
  });

  it('rejects missing, invalid, and expired JWT tokens with 401', async () => {
    const missingRes = await request(app.getHttpServer()).get('/auth/me').expect(401);
    expect(missingRes.body.error.code).toBe('UNAUTHORIZED');

    const invalidRes = await request(app.getHttpServer())
      .get('/auth/me')
      .set('Authorization', 'Bearer not.a.valid.jwt')
      .expect(401);
    expect(invalidRes.body.error.code).toBe('INVALID_TOKEN');

    const { accessToken: expiredToken } = jwtTokenService.signAccessToken(
      {
        sub: fakeDb.seed.users[0].id,
        email: fakeDb.seed.users[0].email,
        role: 'PHARMACY_ADMIN',
        pharmacyId: fakeDb.seed.pharmacies[0].id,
        patientId: null,
      },
      -10,
    );

    const expiredRes = await request(app.getHttpServer())
      .get('/auth/me')
      .set('Authorization', `Bearer ${expiredToken}`)
      .expect(401);
    expect(expiredRes.body.error.code).toBe('TOKEN_EXPIRED');
  });

  it('rotates refresh tokens, revokes session family on replay, and supports logout', async () => {
    const loginRes = await request(app.getHttpServer())
      .post('/auth/login')
      .send({
        email: 'admin.depota@flowfarmaa.test',
        password: DEMO_PASSWORD_PLAINTEXT,
      })
      .expect(200);

    const firstRefresh = loginRes.body.refreshToken as string;

    const refreshRes = await request(app.getHttpServer())
      .post('/auth/refresh')
      .send({ refreshToken: firstRefresh })
      .expect(200);

    const secondRefresh = refreshRes.body.refreshToken as string;
    expect(secondRefresh).not.toBe(firstRefresh);

    // Replaying the already-rotated firstRefresh triggers reuse detection
    const replayRes = await request(app.getHttpServer())
      .post('/auth/refresh')
      .send({ refreshToken: firstRefresh })
      .expect(401);
    expect(replayRes.body.error.code).toBe('REFRESH_TOKEN_REUSED');

    // Because reuse revoked all user sessions, secondRefresh must also be rejected
    await request(app.getHttpServer())
      .post('/auth/refresh')
      .send({ refreshToken: secondRefresh })
      .expect(401);

    // Fresh login + logout invalidates token
    const freshLogin = await request(app.getHttpServer())
      .post('/auth/login')
      .send({
        email: 'admin.depota@flowfarmaa.test',
        password: DEMO_PASSWORD_PLAINTEXT,
      })
      .expect(200);

    await request(app.getHttpServer())
      .post('/auth/logout')
      .set('Authorization', `Bearer ${freshLogin.body.accessToken}`)
      .send({ refreshToken: freshLogin.body.refreshToken })
      .expect(200);

    await request(app.getHttpServer())
      .post('/auth/refresh')
      .send({ refreshToken: freshLogin.body.refreshToken })
      .expect(401);
  });

  it('denies role violations with 403 ROLE_FORBIDDEN and writes audit log', async () => {
    const docLogin = await request(app.getHttpServer())
      .post('/auth/login')
      .send({
        email: 'doctor.andi@flowfarmaa.test',
        password: DEMO_PASSWORD_PLAINTEXT,
      })
      .expect(200);

    const res = await request(app.getHttpServer())
      .get(`/pharmacies/${fakeDb.seed.pharmacies[0].id}`)
      .set('Authorization', `Bearer ${docLogin.body.accessToken}`)
      .expect(403);

    expect(res.body.error.code).toBe('ROLE_FORBIDDEN');

    const auditEntry = await auditLogModel
      .findOne({ action: 'AUTHZ_ROLE_DENIED', actorUserId: docLogin.body.user.id })
      .lean();
    expect(auditEntry).not.toBeNull();
  });

  it('denies cross-pharmacy access for pharmacists in another depot', async () => {
    const pharmALogin = await request(app.getHttpServer())
      .post('/auth/login')
      .send({
        email: 'pharmacist1.depota@flowfarmaa.test',
        password: DEMO_PASSWORD_PLAINTEXT,
      })
      .expect(200);

    const depotAId = fakeDb.seed.pharmacies[0].id;
    const depotBId = fakeDb.seed.pharmacies[1].id;
    const rxDepotA = fakeDb.prescriptions[0].id;
    const rxDepotB = fakeDb.prescriptions[2].id;

    await request(app.getHttpServer())
      .get(`/pharmacies/${depotAId}`)
      .set('Authorization', `Bearer ${pharmALogin.body.accessToken}`)
      .expect(200);

    const crossPharmacyRes = await request(app.getHttpServer())
      .get(`/pharmacies/${depotBId}`)
      .set('Authorization', `Bearer ${pharmALogin.body.accessToken}`)
      .expect(403);
    expect(crossPharmacyRes.body.error.code).toBe('CROSS_PHARMACY_FORBIDDEN');

    await request(app.getHttpServer())
      .get(`/prescriptions/${rxDepotA}`)
      .set('Authorization', `Bearer ${pharmALogin.body.accessToken}`)
      .expect(200);

    const crossRxRes = await request(app.getHttpServer())
      .get(`/prescriptions/${rxDepotB}`)
      .set('Authorization', `Bearer ${pharmALogin.body.accessToken}`)
      .expect(403);
    expect(crossRxRes.body.error.code).toBe('CROSS_PHARMACY_FORBIDDEN');

    const auditEntry = await auditLogModel
      .findOne({
        action: 'AUTHZ_CROSS_PHARMACY_DENIED',
        actorUserId: pharmALogin.body.user.id,
      })
      .lean();
    expect(auditEntry).not.toBeNull();
  });

  it('prevents a patient from reading another patient prescription', async () => {
    const budiLogin = await request(app.getHttpServer())
      .post('/auth/login')
      .send({
        email: 'patient.budi@flowfarmaa.test',
        password: DEMO_PASSWORD_PLAINTEXT,
      })
      .expect(200);

    const budiRxId = fakeDb.prescriptions[0].id;
    const nadiaRxId = fakeDb.prescriptions[1].id;

    const ownRes = await request(app.getHttpServer())
      .get(`/prescriptions/${budiRxId}`)
      .set('Authorization', `Bearer ${budiLogin.body.accessToken}`)
      .expect(200);
    expect(ownRes.body.id).toBe(budiRxId);

    const otherRes = await request(app.getHttpServer())
      .get(`/prescriptions/${nadiaRxId}`)
      .set('Authorization', `Bearer ${budiLogin.body.accessToken}`)
      .expect(403);
    expect(otherRes.body.error.code).toBe('RESOURCE_ACCESS_DENIED');

    const auditEntry = await auditLogModel
      .findOne({
        action: 'AUTHZ_OWNERSHIP_DENIED',
        actorUserId: budiLogin.body.user.id,
      })
      .lean();
    expect(auditEntry).not.toBeNull();
  });

  it('rate limits excessive /auth/login attempts with 429 RATE_LIMIT_EXCEEDED', async () => {
    let hitRateLimit = false;
    for (let i = 0; i < 15; i += 1) {
      const res = await request(app.getHttpServer()).post('/auth/login').send({
        email: 'doctor.siti@flowfarmaa.test',
        password: 'WrongPassword123!',
      });
      if (res.status === 429) {
        expect(res.body.error.code).toBe('RATE_LIMIT_EXCEEDED');
        hitRateLimit = true;
        break;
      }
    }
    expect(hitRateLimit).toBe(true);
  });
});
