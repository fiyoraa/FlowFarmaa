import { INestApplication } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AllExceptionsFilter } from '../src/common/filters/all-exceptions.filter';
import { PrismaService } from '../src/database/prisma.service';
import { HealthModule } from '../src/health/health.module';

describe('HealthController (e2e)', () => {
  let app: INestApplication | undefined;

  async function createTestApp(options: {
    postgresOk: boolean;
    mongoOk: boolean;
  }): Promise<INestApplication> {
    const prismaMock = {
      $queryRaw: options.postgresOk
        ? vi.fn().mockResolvedValue([{ '?column?': 1 }])
        : vi.fn().mockRejectedValue(new Error('connect ECONNREFUSED')),
    };

    const mongoMock = {
      readyState: options.mongoOk ? 1 : 0,
      db: {
        admin: () => ({
          ping: options.mongoOk
            ? vi.fn().mockResolvedValue({ ok: 1 })
            : vi.fn().mockRejectedValue(new Error('Mongo unreachable')),
        }),
      },
    };

    const moduleRef = await Test.createTestingModule({
      imports: [HealthModule],
    })
      .useMocker((token) => {
        if (token === PrismaService) return prismaMock;
        if (token === getConnectionToken()) return mongoMock;
        return undefined;
      })
      .overrideProvider(PrismaService)
      .useValue(prismaMock)
      .compile();

    const testApp = moduleRef.createNestApplication();
    testApp.useGlobalFilters(new AllExceptionsFilter());
    await testApp.init();
    return testApp;
  }

  afterEach(async () => {
    if (app) {
      await app.close();
      app = undefined;
    }
  });

  it('GET /health returns 200 ok when PostgreSQL and MongoDB are reachable', async () => {
    app = await createTestApp({ postgresOk: true, mongoOk: true });

    const res = await request(app.getHttpServer()).get('/health').expect(200);

    expect(res.body.status).toBe('ok');
    expect(res.body.services.api.status).toBe('up');
    expect(res.body.services.postgres.status).toBe('up');
    expect(res.body.services.mongodb.status).toBe('up');
    expect(typeof res.body.timestamp).toBe('string');
  });

  it('GET /health returns 503 degraded when PostgreSQL is unreachable', async () => {
    app = await createTestApp({ postgresOk: false, mongoOk: true });

    const res = await request(app.getHttpServer()).get('/health').expect(503);

    expect(res.body.status).toBe('degraded');
    expect(res.body.services.postgres).toEqual({
      status: 'down',
      message: 'PostgreSQL unreachable',
    });
    expect(res.body.services.mongodb.status).toBe('up');
  });

  it('GET /health returns 503 degraded when MongoDB is unreachable', async () => {
    app = await createTestApp({ postgresOk: true, mongoOk: false });

    const res = await request(app.getHttpServer()).get('/health').expect(503);

    expect(res.body.status).toBe('degraded');
    expect(res.body.services.postgres.status).toBe('up');
    expect(res.body.services.mongodb).toEqual({
      status: 'down',
      message: 'MongoDB unreachable',
    });
  });

  it('GET /unknown returns 404 in the standard error envelope', async () => {
    app = await createTestApp({ postgresOk: true, mongoOk: true });

    const res = await request(app.getHttpServer()).get('/non-existent').expect(404);

    expect(res.body).toEqual({
      error: {
        code: 'NOT_FOUND',
        message: expect.any(String),
      },
    });
  });
});
