import { ReturnQueryService } from '../../src/modules/returns/application/return-query.service';

const TENANT = '11111111-1111-1111-1111-111111111111';
const ORG = '22222222-2222-2222-2222-222222222222';
const RETURN = '33333333-3333-3333-3333-333333333333';

function returnRow(overrides: Record<string, unknown> = {}) {
  return {
    id: RETURN,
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

function decimal(value: string) {
  return { toString: () => value };
}

function detailRow(overrides: Record<string, unknown> = {}) {
  return {
    ...returnRow({
      status: 'RECEIVED',
      invoiceId: '99999999-9999-9999-9999-999999999999',
      receivedAt: new Date('2026-12-02T12:00:00.000Z'),
      receivedBy: '55555555-5555-5555-5555-555555555555',
      receivedWarehouseId: 'WH-1',
      creditedAt: null,
      creditedBy: null,
    }),
    lines: [
      {
        id: 'line-1',
        lineNo: 1,
        productId: '66666666-6666-6666-6666-666666666666',
        quantity: decimal('2'),
        unitPrice: decimal('100'),
        taxableValue: decimal('180'),
        taxRate: decimal('12'),
        hsnCode: '30049099',
        description: 'Dolo 650mg',
        product: { name: 'Dolo 650mg' },
      },
    ],
    creditNote: null,
    ...overrides,
  };
}

function makeService(
  rows: readonly unknown[] = [returnRow()],
  total = rows.length,
  detail: unknown = detailRow(),
) {
  const findMany = jest.fn(async (_args: Record<string, unknown>) => rows);
  const count = jest.fn(async (_args: Record<string, unknown>) => total);
  const findFirst = jest.fn(async (_args: Record<string, unknown>) => detail);
  const prisma = {
    returnRequest: { findMany, count, findFirst },
  } as unknown as ConstructorParameters<typeof ReturnQueryService>[0];
  return { service: new ReturnQueryService(prisma), findMany, count, findFirst };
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

  it('lets the caller scope override a supplied organisation filter', async () => {
    const { service, findMany } = makeService();

    await service.list(TENANT, { organisationId: 'another-org' }, { organisationId: ORG });

    expect(findMany.mock.calls[0]?.[0]?.where).toMatchObject({ organisationId: ORG });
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

  it('reads a detail with its lines, receipt fields and money at paisa scale', async () => {
    const { service, findFirst } = makeService();

    const detail = await service.getDetail(TENANT, RETURN, { organisationId: ORG });

    expect(findFirst.mock.calls[0]?.[0]).toMatchObject({
      where: { id: RETURN, tenantId: TENANT, organisationId: ORG },
    });
    expect(detail.receivedAt).toBe('2026-12-02T12:00:00.000Z');
    expect(detail.receivedWarehouseId).toBe('WH-1');
    expect(detail.creditedAt).toBeNull();
    expect(detail.lines).toEqual([
      {
        id: 'line-1',
        lineNo: 1,
        productId: '66666666-6666-6666-6666-666666666666',
        productName: 'Dolo 650mg',
        quantity: '2',
        receiveQuantity: '2',
        unitPrice: '100.00',
        taxableValue: '180.00',
        taxRate: '12',
        hsnCode: '30049099',
        description: 'Dolo 650mg',
      },
    ]);
    expect(detail.creditNote).toBeNull();
  });

  it('maps an issued credit note onto the detail', async () => {
    const { service } = makeService([], 0, {
      ...detailRow({ status: 'CREDITED', creditedAt: new Date('2026-12-02T13:00:00.000Z') }),
      creditNote: {
        id: 'cn-1',
        creditNoteNumber: 'CN/2026-27/000001',
        status: 'ISSUED',
        noteDate: new Date('2026-12-02T13:00:00.000Z'),
        taxableAmount: decimal('180'),
        totalTax: decimal('21.6'),
        total: decimal('202'),
        currency: 'INR',
      },
    });

    const detail = await service.getDetail(TENANT, RETURN);

    expect(detail.creditNote).toMatchObject({
      creditNoteNumber: 'CN/2026-27/000001',
      taxableAmount: '180.00',
      totalTax: '21.60',
      total: '202.00',
    });
    expect(detail.creditedAt).toBe('2026-12-02T13:00:00.000Z');
  });

  it('never exposes a write method', () => {
    const service = makeService().service;
    expect(Object.getOwnPropertyNames(Object.getPrototypeOf(service))).toEqual([
      'constructor',
      'list',
      'getById',
      'getDetail',
    ]);
  });
});
