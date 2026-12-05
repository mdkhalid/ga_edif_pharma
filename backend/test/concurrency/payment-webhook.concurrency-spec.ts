import { createHmac, randomUUID } from 'node:crypto';

import type { ExtendedPrismaClient } from '../../src/database/prisma.service';
import { AuditService } from '../../src/modules/audit/application/audit.service';
import { PaymentService } from '../../src/modules/payments/application/payment.service';
import { PaymentRepositoryPrisma } from '../../src/modules/payments/infra/payment.repository.prisma';
import { MockPaymentGateway } from '../../src/modules/payments/infra/payment-gateways/mock-gateway';
import { verifyWebhookSignature } from '../../src/modules/payments/domain/webhook-signature';
import { UnitOfWork } from '../../src/database/unit-of-work';
import { requestContext } from '../../src/common/context/request-context';
import { asTenantUser, createTestPrisma } from '../support/database';

/**
 * Payment webhook idempotency under contention against real PostgreSQL.
 *
 * The in-memory unit spec proves the ledger's duplicate gate; this proves the
 * DB-backed path: a signed gateway callback is recorded once, a redelivery is
 * reported as duplicate, and concurrent deliveries collapse to a single
 * captured event / single status transition.
 */
describe('payment webhook idempotency under contention (concurrency)', () => {
  let prisma: ExtendedPrismaClient;
  let service: PaymentService;
  let tenantId: string;

  const webhookSecret = 'test-webhook-secret';

  beforeAll(async () => {
    prisma = createTestPrisma();
    tenantId = randomUUID();
    const uow = new UnitOfWork(prisma);
    const repo = new PaymentRepositoryPrisma(prisma, uow);
    const audit = new AuditService(prisma);
    const config = {
      payments: {
        webhookSecret,
        defaultProvider: 'mock',
        razorpay: { keyId: '', keySecret: '', webhookSecret: '' },
      },
    } as never;
    service = new PaymentService(
      repo,
      new MockPaymentGateway(),
      prisma,
      audit,
      config,
    );

    await requestContext.runUnscoped(async () => {
      await prisma.tenant.create({
        data: { id: tenantId, code: `pay-${tenantId.slice(0, 8)}`, name: 'Pay Webhook Tenant' },
      });
    });
  });

  afterAll(async () => {
    if (prisma === undefined) return;
    await requestContext.runUnscoped(async () => {
      await prisma.$transaction(async (tx) => {
        await tx.$executeRawUnsafe(`SET LOCAL medichain.allow_audit_mutation = 'on'`);
        await tx.paymentEvent.deleteMany({ where: { tenantId } });
        await tx.payment.deleteMany({ where: { tenantId } });
        await tx.customerOrder.deleteMany({ where: { tenantId } });
        await tx.organisation.deleteMany({ where: { tenantId } });
        await tx.auditLog.deleteMany({ where: { tenantId } });
        await tx.tenant.deleteMany({ where: { id: tenantId } });
      });
    });
    await prisma.$disconnect();
  });

  async function seedAuthorizedPayment(): Promise<{ paymentId: string }> {
    const organisationId = randomUUID();
    const orderId = randomUUID();
    const paymentId = randomUUID();
    await asTenantUser(tenantId, async () => {
      await prisma.organisation.create({
        data: {
          id: organisationId,
          tenantId,
          type: 'PHARMACY',
          legalName: `Org ${organisationId.slice(0, 6)}`,
          status: 'ACTIVE',
        },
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
          {
            tenantId,
            paymentId,
            type: 'INTENT_CREATED',
            status: 'PENDING',
            amount: 100,
            idempotencyKey: `idem-${paymentId}`,
          },
          {
            tenantId,
            paymentId,
            type: 'GATEWAY_REQUESTED',
            status: 'PROCESSING',
            amount: 100,
            gatewayReference: `mock_${paymentId}`,
          },
          {
            tenantId,
            paymentId,
            type: 'GATEWAY_AUTHORIZED',
            status: 'AUTHORIZED',
            amount: 100,
            gatewayReference: `mock_${paymentId}`,
          },
        ],
      });
    });
    return { paymentId };
  }

  function signed(event: {
    eventId: string;
    paymentId: string;
    type: 'CAPTURED' | 'AUTHORIZED' | 'FAILED';
    amount: string;
  }): { rawBody: string; signature: string } {
    const rawBody = JSON.stringify(event);
    const signature = createHmac('sha256', webhookSecret).update(rawBody, 'utf8').digest('hex');
    // Guard the test fixture itself: the same verifier the service uses must accept it.
    verifyWebhookSignature({ payload: rawBody, signature, secret: webhookSecret });
    return { rawBody, signature };
  }

  it('records a captured webhook once and reports duplicates on redelivery', async () => {
    const { paymentId } = await seedAuthorizedPayment();
    const event = {
      eventId: `evt-${randomUUID()}`,
      paymentId,
      type: 'CAPTURED' as const,
      amount: '100.00',
    };
    const { rawBody, signature } = signed(event);

    const first = await service.handleWebhook('mock', event, rawBody, signature);
    const second = await service.handleWebhook('mock', event, rawBody, signature);

    expect(first).toEqual({ received: true, duplicate: false });
    expect(second).toEqual({ received: true, duplicate: true });

    const captured = await asTenantUser(tenantId, async () =>
      prisma.paymentEvent.findMany({ where: { paymentId, type: 'GATEWAY_CAPTURED' } }),
    );
    expect(captured).toHaveLength(1);

    const payment = await asTenantUser(tenantId, async () =>
      prisma.payment.findFirst({ where: { id: paymentId } }),
    );
    expect(payment?.status).toBe('CAPTURED');
  });

  it('keeps a single captured event when the same webhook is delivered concurrently', async () => {
    const { paymentId } = await seedAuthorizedPayment();
    const event = {
      eventId: `evt-${randomUUID()}`,
      paymentId,
      type: 'CAPTURED' as const,
      amount: '100.00',
    };
    const { rawBody, signature } = signed(event);

    const results = await Promise.all(
      Array.from({ length: 5 }, () => service.handleWebhook('mock', event, rawBody, signature)),
    );

    expect(results.filter((r) => !r.duplicate)).toHaveLength(1);
    expect(results.filter((r) => r.duplicate)).toHaveLength(4);

    const captured = await asTenantUser(tenantId, async () =>
      prisma.paymentEvent.findMany({ where: { paymentId, type: 'GATEWAY_CAPTURED' } }),
    );
    expect(captured).toHaveLength(1);

    const payment = await asTenantUser(tenantId, async () =>
      prisma.payment.findFirst({ where: { id: paymentId } }),
    );
    expect(payment?.status).toBe('CAPTURED');
  });

  it('rejects a webhook whose amount does not match the payment', async () => {
    const { paymentId } = await seedAuthorizedPayment();
    const event = {
      eventId: `evt-${randomUUID()}`,
      paymentId,
      type: 'CAPTURED' as const,
      amount: '1.00',
    };
    const { rawBody, signature } = signed(event);

    await expect(service.handleWebhook('mock', event, rawBody, signature)).rejects.toThrow(
      /amount does not match/i,
    );

    const payment = await asTenantUser(tenantId, async () =>
      prisma.payment.findFirst({ where: { id: paymentId } }),
    );
    expect(payment?.status).toBe('AUTHORIZED'); // unchanged on rejected webhook
  });
});
