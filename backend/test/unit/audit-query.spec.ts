import { AuditQueryService } from '../../src/modules/audit/application/audit-query.service';

/**
 * The audit reader is pinned at the Prisma seam: it must scope to the tenant,
 * translate each supported filter into a `where` clause, page deterministically
 * and hand back ISO timestamps without changing the JSON payloads.
 *
 * A stub cannot prove the SQL runs against `audit_log`, or that the scoping
 * extension also injects a filter. What it can prove is that the service does
 * not drop its own tenant filter and never calls a write method — both of
 * which matter for a trail that is meant to be append-only.
 */

const TENANT = '11111111-1111-1111-1111-111111111111';
const ACTOR = '22222222-2222-2222-2222-222222222222';

function row(overrides: Record<string, unknown> = {}) {
  return {
    id: '33333333-3333-3333-3333-333333333333',
    tenantId: TENANT,
    action: 'auth.login.failed',
    entity: null,
    entityId: null,
    actorType: 'SYSTEM',
    actorId: null,
    actorEmail: 'buyer@example.test',
    actorRole: null,
    outcome: 'FAILURE',
    correlationId: 'corr-1',
    requestId: 'req-1',
    ipAddress: '127.0.0.1',
    userAgent: 'jest',
    changes: { status: { from: 'PLACED', to: 'CONFIRMED' } },
    metadata: { reason: 'bad password' },
    createdAt: new Date('2026-11-30T10:20:30.000Z'),
    ...overrides,
  };
}

function makeService(rows: ReturnType<typeof row>[] = [row()], total = rows.length) {
  const findMany = jest.fn(async (_args: Record<string, unknown>) => rows);
  const count = jest.fn(async (_args: Record<string, unknown>) => total);
  const prisma = { auditLog: { findMany, count } } as unknown as ConstructorParameters<
    typeof AuditQueryService
  >[0];
  return { service: new AuditQueryService(prisma), findMany, count };
}

describe('AuditQueryService', () => {
  it('scopes to the tenant, applies every filter and pages newest first', async () => {
    const { service, findMany, count } = makeService();

    await service.list(TENANT, {
      action: 'auth.login',
      entity: 'Order',
      outcome: 'FAILURE',
      actorId: ACTOR,
      correlationId: 'corr-1',
      page: 3,
      pageSize: 10,
    });

    expect(findMany).toHaveBeenCalledTimes(1);
    expect(findMany.mock.calls[0]?.[0]).toMatchObject({
      where: {
        tenantId: TENANT,
        action: { contains: 'auth.login', mode: 'insensitive' },
        entity: 'Order',
        outcome: 'FAILURE',
        actorId: ACTOR,
        correlationId: 'corr-1',
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: 20,
      take: 10,
    });
    expect(count).toHaveBeenCalledWith({
      where: expect.objectContaining({ tenantId: TENANT }),
    });
  });

  it('keeps the tenant filter even when no other filter is supplied', async () => {
    const { service, findMany } = makeService();

    await service.list(TENANT, {});

    expect(findMany.mock.calls[0]?.[0]?.where).toEqual({ tenantId: TENANT });
  });

  it('maps rows to ISO timestamps and preserves the JSON payloads', async () => {
    const { service } = makeService();
    const page = await service.list(TENANT, {});
    const first = page.data[0];

    expect(first?.createdAt).toBe('2026-11-30T10:20:30.000Z');
    expect(first?.changes).toEqual({ status: { from: 'PLACED', to: 'CONFIRMED' } });
    expect(first?.metadata).toEqual({ reason: 'bad password' });
    expect(page.meta).toEqual({
      page: 1,
      pageSize: 25,
      total: 1,
      totalPages: 1,
      hasNext: false,
      hasPrev: false,
    });
  });

  it('never exposes a write method', () => {
    const service = makeService().service;
    expect(Object.getOwnPropertyNames(Object.getPrototypeOf(service))).toEqual([
      'constructor',
      'list',
    ]);
  });
});
