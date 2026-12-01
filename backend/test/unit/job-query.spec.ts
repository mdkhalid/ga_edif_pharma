import { JobQueryService } from '../../src/modules/jobs/application/job-query.service';

/**
 * The job reader is pinned at the Prisma seam: the tenant filter must survive
 * every call, the payload must never be selected, and the supported filters and
 * paging must reach the query intact. A stub cannot prove the SQL, but it can
 * prove those three properties of the read surface.
 */

const TENANT = '11111111-1111-1111-1111-111111111111';

function jobRow(overrides: Record<string, unknown> = {}) {
  return {
    id: '22222222-2222-2222-2222-222222222222',
    tenantId: TENANT,
    eventType: 'order.placed',
    aggregateType: 'CustomerOrder',
    aggregateId: '33333333-3333-3333-3333-333333333333',
    status: 'DEAD',
    attempts: 10,
    maxAttempts: 10,
    lastError: 'relay gave up',
    publishedAt: null,
    availableAt: new Date('2026-12-01T10:00:00.000Z'),
    createdAt: new Date('2026-12-01T09:00:00.000Z'),
    ...overrides,
  };
}

function makeService(rows = [jobRow()], total = rows.length) {
  const findMany = jest.fn(async (_args: Record<string, unknown>) => rows);
  const count = jest.fn(async (_args: Record<string, unknown>) => total);
  const prisma = { outboxEvent: { findMany, count } } as unknown as ConstructorParameters<
    typeof JobQueryService
  >[0];
  return { service: new JobQueryService(prisma), findMany, count };
}

describe('JobQueryService', () => {
  it('scopes to the tenant, applies every filter and pages newest first', async () => {
    const { service, findMany, count } = makeService();

    await service.list(TENANT, {
      status: 'DEAD',
      eventType: 'order.placed',
      aggregateType: 'CustomerOrder',
      page: 3,
      pageSize: 10,
    });

    expect(findMany.mock.calls[0]?.[0]).toMatchObject({
      where: {
        tenantId: TENANT,
        status: 'DEAD',
        eventType: { contains: 'order.placed', mode: 'insensitive' },
        aggregateType: 'CustomerOrder',
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: 20,
      take: 10,
    });
    expect(count).toHaveBeenCalledWith({
      where: expect.objectContaining({ tenantId: TENANT }),
    });
  });

  it('keeps the tenant filter when no other filter is supplied', async () => {
    const { service, findMany } = makeService();

    await service.list(TENANT, {});

    expect(findMany.mock.calls[0]?.[0]?.where).toEqual({ tenantId: TENANT });
  });

  it('never selects the payload, which can hold business data', async () => {
    const { service, findMany } = makeService();

    await service.list(TENANT, {});

    expect(findMany.mock.calls[0]?.[0]?.select).not.toHaveProperty('payload');
  });

  it('maps timestamps to ISO strings and keeps queue details', async () => {
    const { service } = makeService();
    const first = (await service.list(TENANT, {})).data[0];

    expect(first?.status).toBe('DEAD');
    expect(first?.attempts).toBe(10);
    expect(first?.lastError).toBe('relay gave up');
    expect(first?.publishedAt).toBeNull();
    expect(first?.availableAt).toBe('2026-12-01T10:00:00.000Z');
    expect(first?.createdAt).toBe('2026-12-01T09:00:00.000Z');
    expect(first).not.toHaveProperty('payload');
  });

  it('formats a published job with an ISO timestamp', async () => {
    const { service } = makeService([jobRow({ publishedAt: new Date('2026-12-01T11:00:00.000Z') })]);

    expect((await service.list(TENANT, {})).data[0]?.publishedAt).toBe(
      '2026-12-01T11:00:00.000Z',
    );
  });

  it('never exposes a write method', () => {
    const service = makeService().service;
    expect(Object.getOwnPropertyNames(Object.getPrototypeOf(service))).toEqual([
      'constructor',
      'list',
    ]);
  });
});
