import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';

import { AppModule } from '../../src/app.module';

/**
 * Minimal API e2e smoke: boots the real Nest application and verifies the
 * health surface responds. This proves the module graph wires up (DI/config)
 * against a real Postgres. It intentionally avoids business flows (covered by
 * integration/concurrency specs) so it stays stable.
 *
 * Requires DATABASE_URL (and the usual required env vars). Redis is optional;
 * the app degrades when unreachable.
 */
describe('health (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    // Provide the minimum required env for config validation when running
    // locally without a full .env loaded by the shell.
    process.env.NODE_ENV ??= 'test';
    process.env.APP_ROLE ??= 'api';
    process.env.API_PREFIX ??= 'api/v1';
    process.env.JWT_ACCESS_SECRET ??= 'test-access-secret-32-chars-minimum!!';
    process.env.JWT_REFRESH_SECRET ??= 'test-refresh-secret-32-chars-minimum!';
    process.env.ENCRYPTION_KEY ??= 'MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY=';
    process.env.REDIS_URL ??= 'redis://127.0.0.1:6399';
    process.env.CORS_ORIGINS ??= 'http://localhost:3000';
    process.env.RATE_LIMIT_ENABLED ??= 'false';

    const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = mod.createNestApplication();
    app.setGlobalPrefix('api/v1', { exclude: ['health', 'health/live', 'health/ready', 'metrics'] });
    await app.init();
  });

  afterAll(async () => {
    if (app) await app.close();
  });

  it('GET /health/live returns 200', async () => {
    const res = await request(app.getHttpServer()).get('/health/live').expect(200);
    expect(res.body.status).toBe('ok');
  });

  it('GET /health/ready returns 200 or 503 with a structured body', async () => {
    const res = await request(app.getHttpServer()).get('/health/ready');
    expect([200, 503]).toContain(res.status);
    expect(res.body).toHaveProperty('status');
    expect(res.body).toHaveProperty('checks');
  });
});
