import { Prisma } from '@prisma/client';

import type { ReturnRequestDetail } from '@medichain/shared-types';

import {
  BusinessRuleViolationError,
  NotFoundError,
  ValidationFailedError,
} from '../../src/common/exceptions/domain.exception';
import { ReturnWriteService } from '../../src/modules/returns/application/return-write.service';

const TENANT = '11111111-1111-1111-1111-111111111111';
const ORG = '22222222-2222-2222-2222-222222222222';
const ORDER = '44444444-4444-4444-4444-444444444444';
const ACTOR = '55555555-5555-5555-5555-555555555555';

const DETAIL = { id: 'r-1' } as unknown as ReturnRequestDetail;

function product(id: string, name: string, hsnCode: string | null, gstRate: number | null) {
  return {
    id,
    name,
    hsnCode,
    gstRate: gstRate === null ? null : new Prisma.Decimal(gstRate),
  };
}

function orderFixture(overrides: Record<string, unknown> = {}) {
  return {
    id: ORDER,
    organisationId: ORG,
    status: 'DELIVERED',
    discount: new Prisma.Decimal(125),
    currency: 'INR',
    orderItems: [
      {
        productId: 'p-1',
        quantity: new Prisma.Decimal(10),
        price: new Prisma.Decimal(100),
        product: product('p-1', 'Dolo 650mg', '30049099', 12),
      },
      {
        productId: 'p-2',
        quantity: new Prisma.Decimal(5),
        price: new Prisma.Decimal(50),
        product: product('p-2', 'Crocin', '30049098', 5),
      },
    ],
    ...overrides,
  };
}

function makeService(
  options: {
    readonly order?: unknown;
    readonly previous?: readonly unknown[];
    readonly invoice?: unknown;
  } = {},
) {
  const create = jest.fn(async (_args: Record<string, unknown>) => ({ id: 'r-1' }));
  const tx = {
    customerOrder: {
      findFirst: jest.fn(async () => (options.order === undefined ? orderFixture() : options.order)),
    },
    returnRequest: {
      findMany: jest.fn(async () => options.previous ?? []),
      create,
    },
    invoice: {
      findFirst: jest.fn(async () =>
        'invoice' in options ? options.invoice : { id: 'inv-1', lines: [] },
      ),
    },
  };

  const transaction = jest.fn(async (fn: (client: unknown) => Promise<unknown>) => fn(tx));
  const recordInTransaction = jest.fn(async () => undefined);
  const getDetail = jest.fn(async () => DETAIL);

  const uow = { transaction } as unknown as ConstructorParameters<typeof ReturnWriteService>[0];
  const audit = { recordInTransaction } as unknown as ConstructorParameters<
    typeof ReturnWriteService
  >[1];
  const returns = { getDetail } as unknown as ConstructorParameters<typeof ReturnWriteService>[2];

  return {
    service: new ReturnWriteService(uow, audit, returns),
    create,
    recordInTransaction,
    getDetail,
  };
}

describe('ReturnWriteService — raising a return', () => {
  it('refuses a caller with no organisation', async () => {
    const { service } = makeService();

    await expect(
      service.raise(TENANT, null, ACTOR, {
        orderId: ORDER,
        reason: 'DAMAGED',
        lines: [{ productId: 'p-1', quantity: '1' }],
      }),
    ).rejects.toBeInstanceOf(ValidationFailedError);
  });

  it('returns not-found for an order outside the caller organisation', async () => {
    const { service } = makeService({ order: null });

    await expect(
      service.raise(TENANT, ORG, ACTOR, {
        orderId: ORDER,
        reason: 'DAMAGED',
        lines: [{ productId: 'p-1', quantity: '1' }],
      }),
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it('refuses an order that has not been delivered', async () => {
    const { service } = makeService({ order: orderFixture({ status: 'DISPATCHED' }) });

    await expect(
      service.raise(TENANT, ORG, ACTOR, {
        orderId: ORDER,
        reason: 'DAMAGED',
        lines: [{ productId: 'p-1', quantity: '1' }],
      }),
    ).rejects.toBeInstanceOf(BusinessRuleViolationError);
  });

  it('refuses a product that is not on the order', async () => {
    const { service } = makeService();

    await expect(
      service.raise(TENANT, ORG, ACTOR, {
        orderId: ORDER,
        reason: 'DAMAGED',
        lines: [{ productId: 'p-9', quantity: '1' }],
      }),
    ).rejects.toBeInstanceOf(ValidationFailedError);
  });

  it('refuses the same product twice in one return', async () => {
    const { service } = makeService();

    await expect(
      service.raise(TENANT, ORG, ACTOR, {
        orderId: ORDER,
        reason: 'DAMAGED',
        lines: [
          { productId: 'p-1', quantity: '1' },
          { productId: 'p-1', quantity: '2' },
        ],
      }),
    ).rejects.toBeInstanceOf(ValidationFailedError);
  });

  it('caps the quantity at what is still returnable after earlier returns', async () => {
    const { service } = makeService({
      previous: [{ lines: [{ productId: 'p-1', quantity: new Prisma.Decimal(8) }] }],
    });

    await expect(
      service.raise(TENANT, ORG, ACTOR, {
        orderId: ORDER,
        reason: 'DAMAGED',
        lines: [{ productId: 'p-1', quantity: '5' }],
      }),
    ).rejects.toBeInstanceOf(ValidationFailedError);
  });

  it('fails closed when the product has no HSN code or GST rate', async () => {
    const { service } = makeService({
      order: orderFixture({
        orderItems: [
          {
            productId: 'p-1',
            quantity: new Prisma.Decimal(10),
            price: new Prisma.Decimal(100),
            product: product('p-1', 'Dolo 650mg', null, 12),
          },
        ],
      }),
    });

    await expect(
      service.raise(TENANT, ORG, ACTOR, {
        orderId: ORDER,
        reason: 'DAMAGED',
        lines: [{ productId: 'p-1', quantity: '1' }],
      }),
    ).rejects.toBeInstanceOf(BusinessRuleViolationError);
  });

  it('snapshots the discounted net taxable value onto the line', async () => {
    const { service, create, recordInTransaction, getDetail } = makeService();

    const result = await service.raise(TENANT, ORG, ACTOR, {
      orderId: ORDER,
      reason: '  DAMAGED  ',
      notes: '  crushed  ',
      lines: [{ productId: 'p-1', quantity: '5' }],
    });

    const data = create.mock.calls[0]?.[0]?.data as {
      status: string;
      notes: string | null;
      invoiceId: string | null;
      lines: { create: readonly Record<string, unknown>[] };
    };

    // 10 × 100 = 1000 and 5 × 50 = 250; 125 discount is 10%, so the p-1 line
    // nets 900 for all 10 units. Five returned units are 450.
    const line = data.lines.create[0] as {
      taxableValue: Prisma.Decimal;
      unitPrice: Prisma.Decimal;
      quantity: Prisma.Decimal;
      taxRate: Prisma.Decimal;
    };
    expect(line.taxableValue.toString()).toBe('450');
    expect(line.unitPrice.toString()).toBe('100');
    expect(line.quantity.toString()).toBe('5');
    expect(line.taxRate.toString()).toBe('12');
    expect(data.status).toBe('REQUESTED');
    expect(data.notes).toBe('crushed');
    expect(data.invoiceId).toBe('inv-1');

    expect(recordInTransaction).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        action: 'return.request.raised',
        entity: 'ReturnRequest',
        metadata: { orderId: ORDER, lineCount: 1 },
      }),
    );
    expect(getDetail).toHaveBeenCalledWith(TENANT, 'r-1');
    expect(result).toBe(DETAIL);
  });

  it('snapshots the invoice line tax rate and HSN when an invoice exists', async () => {
    const { service, create } = makeService({
      invoice: {
        id: 'inv-1',
        lines: [
          {
            productId: 'p-1',
            taxRate: new Prisma.Decimal(5),
            hsnCode: '30049999',
            description: 'Dolo (as invoiced)',
          },
        ],
      },
    });

    await service.raise(TENANT, ORG, ACTOR, {
      orderId: ORDER,
      reason: 'DAMAGED',
      lines: [{ productId: 'p-1', quantity: '1' }],
    });

    const line = (create.mock.calls[0]?.[0]?.data as {
      lines: { create: readonly Record<string, unknown>[] };
    }).lines.create[0] as {
      taxRate: Prisma.Decimal;
      hsnCode: string;
      description: string;
    };

    expect(line.taxRate.toString()).toBe('5');
    expect(line.hsnCode).toBe('30049999');
    expect(line.description).toBe('Dolo (as invoiced)');
  });

  it('raises without an invoice when the order has none', async () => {
    const { service, create } = makeService({ invoice: null });

    await service.raise(TENANT, ORG, ACTOR, {
      orderId: ORDER,
      reason: 'DAMAGED',
      lines: [{ productId: 'p-2', quantity: '1' }],
    });

    expect((create.mock.calls[0]?.[0]?.data as { invoiceId: string | null }).invoiceId).toBeNull();
  });
});
