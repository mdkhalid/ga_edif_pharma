import { randomUUID } from 'node:crypto';

import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaClient } from '@prisma/client';
import request from 'supertest';

import { AppModule } from '../../src/app.module';

process.env.NODE_ENV = 'test';
process.env.APP_ROLE ??= 'api';
process.env.API_PREFIX ??= 'api/v1';
process.env.JWT_ACCESS_SECRET ??= 'test-access-secret-32-chars-minimum!!';
process.env.JWT_REFRESH_SECRET ??= 'test-refresh-secret-32-chars-minimum!';
process.env.ENCRYPTION_KEY ??= 'MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY=';
process.env.REDIS_URL ??= 'redis://127.0.0.1:6399';
process.env.CORS_ORIGINS ??= 'http://localhost:3000';
process.env.RATE_LIMIT_ENABLED = 'false';
process.env.AUTH_EXPOSE_OTP_IN_RESPONSE = 'true';

/**
 * Auth HTTP e2e smoke: boots the real app and exercises the public auth
 * flow (register -> verify -> login -> /auth/me -> refresh -> logout) and
 * basic rejection cases. Runs against real Postgres.
 */
describe('auth (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaClient;
  let tenantCode: string;

  beforeAll(async () => {
    prisma = new PrismaClient({ datasourceUrl: process.env.DATABASE_URL });
    const tenant = await prisma.tenant.findFirst({ select: { code: true }, orderBy: { createdAt: 'asc' } });
    tenantCode = tenant?.code ?? 'DEFAULT';

    const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = mod.createNestApplication({ rawBody: true });
    app.setGlobalPrefix('api/v1', { exclude: ['health', 'health/live', 'health/ready', 'metrics'] });
    await app.init();
  });

  afterAll(async () => {
    if (app) await app.close();
    if (prisma) await prisma.$disconnect();
  });

  it('rejects protected route without token', async () => {
    await request(app.getHttpServer()).get('/api/v1/auth/me').expect(401);
  });

  it('rejects login with bad credentials', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ identifier: `nobody-${randomUUID()}@example.com`, password: 'WrongPassw0rd!123' });
    // Unknown user is 401; validation issues would be 400.
    expect(res.status).toBe(401);
  });

  it('registers, verifies, logs in, reads profile, refreshes, logs out', async () => {
    const email = `e2e.auth.${Date.now().toString(36)}@example.com`;
    const password = 'Sup3rSecretPassw0rd!';

    const reg = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .set('idempotency-key', randomUUID())
      .send({ fullName: 'E2E Auth', email, password, tenantCode })
      .expect(201);
    expect(reg.body).toHaveProperty('data');

    const issued = await request(app.getHttpServer())
      .post('/api/v1/auth/verify/request')
      .send({ identifier: email })
      .expect(202);
    const code = issued.body.data?.devCode as string | undefined;
    expect(typeof code).toBe('string');

    await request(app.getHttpServer())
      .post('/api/v1/auth/verify')
      .send({ identifier: email, code })
      .expect(200);

    const login = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ identifier: email, password })
      .expect(200);
    expect(login.body.data?.mfaRequired).toBe(false);
    const accessToken = login.body.data?.tokens?.accessToken as string;
    const refreshToken = login.body.data?.tokens?.refreshToken as string;
    expect(typeof accessToken).toBe('string');
    expect(typeof refreshToken).toBe('string');

    const me = await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);
    expect(me.body.data?.email).toBe(email.toLowerCase());

    const refreshed = await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken })
      .expect(200);
    const refreshedAccess = refreshed.body.data?.tokens?.accessToken as string;
    const refreshedRefresh = refreshed.body.data?.tokens?.refreshToken as string;
    expect(typeof refreshedAccess).toBe('string');
    expect(typeof refreshedRefresh).toBe('string');

    const logout = await request(app.getHttpServer())
      .post('/api/v1/auth/logout')
      .set('Authorization', `Bearer ${refreshedAccess}`)
      .send({ refreshToken: refreshedRefresh });
    expect([200, 204]).toContain(logout.status);
  });
});
