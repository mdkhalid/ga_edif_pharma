import { ReturnQueryService } from '../../src/modules/returns/application/return-query.service';

const TENANT = '11111111-1111-1111-1111-111111111111';
const ORG = '22222222-2222-2222-2222-222222222222';

function returnRow(overrides: Record<string, unknown> = {}) {
  return {
    id: '33333333-3333-3333-3333-333333333333',
    tenantId: TENANT,
    organisationId: ORG,
    orderId: '44444444-4444-4444-4444-444444444444',
    invoiceId: null,
    reason: 'DAMAGED',
    status: 'REQUESTED',
    notes: 'box crushed',
    requestedAt: new Date('2026-12-02T10:00:00.000Z'),
    decidedAt: null,
    decidedBy: null,
    decisionReason: null,
    createdAt: new Date('2026-12-02T09:00:00.000Z'),
    ...overrides,
  };
}

function makeService(rows = [returnRow()], total = rows.length) {
  const findMany = jest.fn(async (_args: Record<string, unknown>) => rows);
  const count = jest.fn(async (_args: Record<string, unknown>) => total);
  const prisma = { returnRequest: { findMany, count } } as unknown as ConstructorParameters<
    typeof ReturnQueryService
  >[0];
  return { service: new ReturnQueryService(prisma), findMany, count };
}

describe('ReturnQueryService', () => {
  it('scopes to the tenant, applies every filter and pages newest first', async () => {
    const { service, findMany, count } = makeService();

    await service.list(TENANT, {
      status: 'REQUESTED',
      organisationId: ORG,
      reason: 'DAMAGED',
      page: 3,
      pageSize: 10,
    });

    expect(findMany.mock.calls[0]?.[0]).toMatchObject({
      where: {
        tenantId: TENANT,
        status: 'REQUESTED',
        organisationId: ORG,
        reason: { contains: 'DAMAGED', mode: 'insensitive' },
      },
      orderBy: [{ requestedAt: 'desc' }, { id: 'desc' }],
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

  it('maps dates to ISO strings and keeps decision details', async () => {
    const { service } = makeService([
      returnRow({
        status: 'REJECTED',
        decidedAt: new Date('2026-12-02T11:00:00.000Z'),
        decidedBy: '55555555-5555-5555-5555-555555555555',
        decisionReason: 'outside return window',
      }),
    ]);
    const first = (await service.list(TENANT, {})).data[0];

    expect(first?.status).toBe('REJECTED');
    expect(first?.requestedAt).toBe('2026-12-02T10:00:00.000Z');
    expect(first?.decidedAt).toBe('2026-12-02T11:00:00.000Z');
    expect(first?.decidedBy).toBe('55555555-5555-5555-5555-555555555555');
    expect(first?.decisionReason).toBe('outside return window');
  });

  it('formats a null decidedAt as null', async () => {
    const { service } = makeService();

    expect((await service.list(TENANT, {})).data[0]?.decidedAt).toBeNull();
  });

  it('never exposes a write method', () => {
    const service = makeService().service;
    expect(Object.getOwnPropertyNames(Object.getPrototypeOf(service))).toEqual([
      'constructor',
      'list',
      'getById',
    ]);
  });
});
