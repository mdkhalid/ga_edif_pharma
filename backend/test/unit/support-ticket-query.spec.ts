import { SupportTicketQueryService } from '../../src/modules/support/application/support-ticket-query.service';

const TENANT = '11111111-1111-1111-1111-111111111111';
const ORG = '22222222-2222-2222-2222-222222222222';
const ORDER = '44444444-4444-4444-4444-444444444444';
const ASSIGNEE = '55555555-5555-5555-5555-555555555555';

function ticketRow(overrides: Record<string, unknown> = {}) {
  return {
    id: '33333333-3333-3333-3333-333333333333',
    tenantId: TENANT,
    organisationId: ORG,
    orderId: ORDER,
    ticketNo: 'TKT-0001',
    subject: 'Short delivery',
    category: 'DELIVERY',
    priority: 'HIGH',
    status: 'OPEN',
    assigneeId: ASSIGNEE,
    raisedBy: null,
    description: 'two strips missing',
    resolvedAt: null,
    closedAt: null,
    createdAt: new Date('2026-12-02T09:00:00.000Z'),
    ...overrides,
  };
}

function makeService(rows = [ticketRow()], total = rows.length) {
  const findMany = jest.fn(async (_args: Record<string, unknown>) => rows);
  const count = jest.fn(async (_args: Record<string, unknown>) => total);
  const prisma = { supportTicket: { findMany, count } } as unknown as ConstructorParameters<
    typeof SupportTicketQueryService
  >[0];
  return { service: new SupportTicketQueryService(prisma), findMany, count };
}

describe('SupportTicketQueryService', () => {
  it('scopes to the tenant, applies every filter and pages newest first', async () => {
    const { service, findMany, count } = makeService();

    await service.list(TENANT, {
      status: 'OPEN',
      priority: 'HIGH',
      category: 'DELIVERY',
      organisationId: ORG,
      orderId: ORDER,
      assigneeId: ASSIGNEE,
      subject: 'short',
      page: 3,
      pageSize: 10,
    });

    expect(findMany.mock.calls[0]?.[0]).toMatchObject({
      where: {
        tenantId: TENANT,
        status: 'OPEN',
        priority: 'HIGH',
        category: 'DELIVERY',
        organisationId: ORG,
        orderId: ORDER,
        assigneeId: ASSIGNEE,
        subject: { contains: 'short', mode: 'insensitive' },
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

  it('maps dates to ISO strings and keeps resolution details', async () => {
    const { service } = makeService([
      ticketRow({
        status: 'RESOLVED',
        resolvedAt: new Date('2026-12-03T12:00:00.000Z'),
        closedAt: null,
      }),
    ]);
    const first = (await service.list(TENANT, {})).data[0];

    expect(first?.status).toBe('RESOLVED');
    expect(first?.createdAt).toBe('2026-12-02T09:00:00.000Z');
    expect(first?.resolvedAt).toBe('2026-12-03T12:00:00.000Z');
  });

  it('formats null optional timestamps as null', async () => {
    const { service } = makeService();

    const first = (await service.list(TENANT, {})).data[0];
    expect(first?.resolvedAt).toBeNull();
    expect(first?.closedAt).toBeNull();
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
