import { ShipmentQueryService } from '../../src/modules/logistics/application/shipment-query.service';

const TENANT = '11111111-1111-1111-1111-111111111111';
const ORG = '22222222-2222-2222-2222-222222222222';
const ORDER = '44444444-4444-4444-4444-444444444444';

function shipmentRow(overrides: Record<string, unknown> = {}) {
  return {
    id: '33333333-3333-3333-3333-333333333333',
    tenantId: TENANT,
    organisationId: ORG,
    orderId: ORDER,
    shipmentNo: 'SHP-0001',
    transporterName: 'BlueDart',
    trackingNumber: 'AWB123456',
    status: 'DISPATCHED',
    warehouseId: 'WH-1',
    failureReason: null,
    expectedDeliveryAt: new Date('2026-12-05T10:00:00.000Z'),
    dispatchedAt: new Date('2026-12-02T10:00:00.000Z'),
    deliveredAt: null,
    ewbNumber: null,
    ewbGeneratedAt: null,
    ewbValidUntil: null,
    podReceivedBy: null,
    podSignedAt: null,
    podNotes: null,
    notes: null,
    lines: [
      {
        id: 'line-1',
        lineNo: 1,
        productId: 'p-1',
        quantity: { toString: () => '2' },
        product: { name: 'Dolo 650mg' },
      },
    ],
    createdAt: new Date('2026-12-02T09:00:00.000Z'),
    ...overrides,
  };
}

function makeService(rows = [shipmentRow()], total = rows.length) {
  const findMany = jest.fn(async (_args: Record<string, unknown>) => rows);
  const count = jest.fn(async (_args: Record<string, unknown>) => total);
  const prisma = { shipment: { findMany, count } } as unknown as ConstructorParameters<
    typeof ShipmentQueryService
  >[0];
  return { service: new ShipmentQueryService(prisma), findMany, count };
}

describe('ShipmentQueryService', () => {
  it('scopes to the tenant, applies every filter and pages newest first', async () => {
    const { service, findMany, count } = makeService();

    await service.list(TENANT, {
      status: 'DISPATCHED',
      organisationId: ORG,
      orderId: ORDER,
      trackingNumber: 'AWB123',
      page: 3,
      pageSize: 10,
    });

    expect(findMany.mock.calls[0]?.[0]).toMatchObject({
      where: {
        tenantId: TENANT,
        status: 'DISPATCHED',
        organisationId: ORG,
        orderId: ORDER,
        trackingNumber: { contains: 'AWB123', mode: 'insensitive' },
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

  it('maps dates to ISO strings and keeps delivery details', async () => {
    const { service } = makeService([
      shipmentRow({
        status: 'DELIVERED',
        deliveredAt: new Date('2026-12-04T12:00:00.000Z'),
      }),
    ]);
    const first = (await service.list(TENANT, {})).data[0];

    expect(first?.status).toBe('DELIVERED');
    expect(first?.createdAt).toBe('2026-12-02T09:00:00.000Z');
    expect(first?.dispatchedAt).toBe('2026-12-02T10:00:00.000Z');
    expect(first?.expectedDeliveryAt).toBe('2026-12-05T10:00:00.000Z');
    expect(first?.deliveredAt).toBe('2026-12-04T12:00:00.000Z');
  });

  it('formats a null optional date as null', async () => {
    const { service } = makeService();

    expect((await service.list(TENANT, {})).data[0]?.deliveredAt).toBeNull();
  });

  it('forces the caller organisation in the buyer list, with no query override', async () => {
    const { service, findMany } = makeService();

    await service.listMine(TENANT, ORG, { status: 'DISPATCHED', pageSize: 10 });

    expect(findMany.mock.calls[0]?.[0]).toMatchObject({
      where: { tenantId: TENANT, organisationId: ORG, status: 'DISPATCHED' },
      take: 10,
    });
  });

  it('uses the same projection for buyer and admin lists', async () => {
    const { service, findMany } = makeService();

    await service.listMine(TENANT, ORG, {});
    await service.list(TENANT, {});

    expect(findMany.mock.calls[0]?.[0].select).toEqual(findMany.mock.calls[1]?.[0].select);
  });

  it('exposes the warehouse and the lines with their product names', async () => {
    const { service } = makeService();

    const first = (await service.list(TENANT, {})).data[0];
    expect(first?.warehouseId).toBe('WH-1');
    expect(first?.lines).toEqual([
      {
        id: 'line-1',
        lineNo: 1,
        productId: 'p-1',
        productName: 'Dolo 650mg',
        quantity: '2',
      },
    ]);
  });

  it('maps the e-way bill and POD dates to ISO strings', async () => {
    const { service } = makeService([
      shipmentRow({
        ewbNumber: '123456789012',
        ewbGeneratedAt: new Date('2026-12-02T10:05:00.000Z'),
        ewbValidUntil: new Date('2026-12-03T10:00:00.000Z'),
        podReceivedBy: 'R. Sharma',
        podSignedAt: new Date('2026-12-04T12:10:00.000Z'),
        podNotes: 'Seal intact',
      }),
    ]);

    const first = (await service.list(TENANT, {})).data[0];
    expect(first).toMatchObject({
      ewbNumber: '123456789012',
      ewbGeneratedAt: '2026-12-02T10:05:00.000Z',
      ewbValidUntil: '2026-12-03T10:00:00.000Z',
      podReceivedBy: 'R. Sharma',
      podSignedAt: '2026-12-04T12:10:00.000Z',
      podNotes: 'Seal intact',
    });
  });

  it('never exposes a write method', () => {
    const service = makeService().service;
    expect(Object.getOwnPropertyNames(Object.getPrototypeOf(service))).toEqual([
      'constructor',
      'list',
      'listMine',
      'page',
      'getById',
    ]);
  });
});
