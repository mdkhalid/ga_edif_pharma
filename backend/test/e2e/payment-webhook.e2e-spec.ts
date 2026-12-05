import { createHmac, randomUUID } from 'node:crypto';

import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaClient } from '@prisma/client';
import request from 'supertest';

import { AppModule } from '../../src/app.module';

const webhookSecret = 'e2e-webhook-secret';
// Must be set before the Nest config module reads process.env.
process.env.PAYMENT_WEBHOOK_SECRET = webhookSecret;
process.env.NODE_ENV ??= 'test';
process.env.APP_ROLE ??= 'api';
process.env.API_PREFIX ??= 'api/v1';
process.env.JWT_ACCESS_SECRET ??= 'test-access-secret-32-chars-minimum!!';
process.env.JWT_REFRESH_SECRET ??= 'test-refresh-secret-32-chars-minimum!';
process.env.ENCRYPTION_KEY ??= 'MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY=';
process.env.REDIS_URL ??= 'redis://127.0.0.1:6399';
process.env.CORS_ORIGINS ??= 'http://localhost:3000';
process.env.RATE_LIMIT_ENABLED ??= 'false';

/**
 * Payment webhook HTTP e2e: boots the real app and exercises the signed
 * webhook endpoint over HTTP (raw body + HMAC). This codifies the manual
 * live-HTTP smoke: valid capture -> 200, redelivery -> duplicate, bad
 * signature -> 400 with no DB effect.
 */
describe('payment webhook (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaClient;
  let paymentId: string;
  let tenantId: string;
  let organisationId: string;
  let orderId: string;

  beforeAll(async () => {
    prisma = new PrismaClient({ datasourceUrl: process.env.DATABASE_URL });
    const seeded = await seedAuthorizedPayment(prisma);
    tenantId = seeded.tenantId;
    organisationId = seeded.organisationId;
    orderId = seeded.orderId;
    paymentId = seeded.paymentId;

    const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = mod.createNestApplication({ rawBody: true });
    app.setGlobalPrefix('api/v1', { exclude: ['health', 'health/live', 'health/ready', 'metrics'] });
    await app.init();
  });

  afterAll(async () => {
    if (app) await app.close();
    if (prisma) {
      await prisma.paymentEvent.deleteMany({ where: { paymentId } });
      await prisma.payment.deleteMany({ where: { id: paymentId } });
      await prisma.customerOrder.deleteMany({ where: { id: orderId } });
      await prisma.organisation.deleteMany({ where: { id: organisationId } });
      await prisma.tenant.deleteMany({ where: { id: tenantId } });
      await prisma.$disconnect();
    }
  });

  it('accepts a valid signed capture webhook, dedupes redelivery, rejects bad signature', async () => {
    const event = { eventId: `evt-e2e-${randomUUID()}`, paymentId, type: 'CAPTURED', amount: '100.00' };
    const rawBody = JSON.stringify(event);
    const signature = createHmac('sha256', webhookSecret).update(rawBody, 'utf8').digest('hex');

    const first = await request(app.getHttpServer())
      .post('/api/v1/payments/webhooks')
      .set('Content-Type', 'application/json')
      .set('x-payment-provider', 'mock')
      .set('x-payment-signature', signature)
      .send(rawBody)
      .expect(200);
    expect(first.body).toEqual({ received: true, duplicate: false });

    const second = await request(app.getHttpServer())
      .post('/api/v1/payments/webhooks')
      .set('Content-Type', 'application/json')
      .set('x-payment-provider', 'mock')
      .set('x-payment-signature', signature)
      .send(rawBody)
      .expect(200);
    expect(second.body).toEqual({ received: true, duplicate: true });

    await request(app.getHttpServer())
      .post('/api/v1/payments/webhooks')
      .set('Content-Type', 'application/json')
      .set('x-payment-provider', 'mock')
      .set('x-payment-signature', 'deadbeef')
      .send(rawBody)
      .expect(400);

    const payment = await prisma.payment.findUnique({ where: { id: paymentId }, select: { status: true } });
    expect(payment?.status).toBe('CAPTURED');
    const captured = await prisma.paymentEvent.findMany({ where: { paymentId, type: 'GATEWAY_CAPTURED' } });
    expect(captured).toHaveLength(1);
  });
});

async function seedAuthorizedPayment(
  prisma: PrismaClient,
): Promise<{ tenantId: string; organisationId: string; orderId: string; paymentId: string }> {
  const tenantId = randomUUID();
  const organisationId = randomUUID();
  const orderId = randomUUID();
  const paymentId = randomUUID();

  await prisma.tenant.create({
    data: { id: tenantId, code: `e2e-${tenantId.slice(0, 8)}`, name: 'E2E Webhook Tenant' },
  });
  await prisma.organisation.create({
    data: { id: organisationId, tenantId, type: 'PHARMACY', legalName: 'E2E Org', status: 'ACTIVE' },
  });
  await prisma.customerOrder.create({
    data: {
      id: orderId,
      tenantId,
      organisationId,
      status: 'PLACED',
      paymentStatus: 'PENDING',
      subtotal: 100,
      discount: 0,
      total: 100,
      currency: 'INR',
    },
  });
  await prisma.payment.create({
    data: {
      id: paymentId,
      tenantId,
      organisationId,
      orderId,
      amount: 100,
      currency: 'INR',
      provider: 'mock',
      gatewayReference: `mock_${paymentId}`,
      idempotencyKey: `idem-${paymentId}`,
      status: 'AUTHORIZED',
    },
  });
  await prisma.paymentEvent.createMany({
    data: [
      { tenantId, paymentId, type: 'INTENT_CREATED', status: 'PENDING', amount: 100, idempotencyKey: `idem-${paymentId}` },
      { tenantId, paymentId, type: 'GATEWAY_REQUESTED', status: 'PROCESSING', amount: 100, gatewayReference: `mock_${paymentId}` },
      { tenantId, paymentId, type: 'GATEWAY_AUTHORIZED', status: 'AUTHORIZED', amount: 100, gatewayReference: `mock_${paymentId}` },
    ],
  });

  return { tenantId, organisationId, orderId, paymentId };
}
