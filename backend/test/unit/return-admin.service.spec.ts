import { Prisma } from '@prisma/client';

import type { ReturnRequestDetail, ReturnRequestSummary } from '@medichain/shared-types';

import {
  BusinessRuleViolationError,
  ConflictError,
  NotFoundError,
  ValidationFailedError,
} from '../../src/common/exceptions/domain.exception';
import { ReturnAdminService } from '../../src/modules/returns/application/return-admin.service';

const TENANT = '11111111-1111-1111-1111-111111111111';
const RETURN = '33333333-3333-3333-3333-333333333333';
const ACTOR = '44444444-4444-4444-4444-444444444444';
const ORG = '22222222-2222-2222-2222-222222222222';

const SUMMARY: ReturnRequestSummary = {
  id: RETURN,
  tenantId: TENANT,
  organisationId: ORG,
  orderId: null,
  invoiceId: null,
  reason: 'DAMAGED',
  status: 'APPROVED',
  notes: null,
  requestedAt: '2026-12-02T09:00:00.000Z',
  decidedAt: '2026-12-02T10:00:00.000Z',
  decidedBy: ACTOR,
  decisionReason: null,
  createdAt: '2026-12-02T09:00:00.000Z',
};

const DETAIL = { id: RETURN, status: 'RECEIVED' } as unknown as ReturnRequestDetail;

interface Options {
  readonly locked?: { status: string } | null;
  readonly lines?: readonly unknown[];
  readonly existingCreditNote?: { creditNoteNumber: string } | null;
  readonly tenant?: { stateCode: string | null; currency: string };
  readonly organisation?: { stateCode: string | null; currentExposure?: string };
}

function makeService(options: Options = {}) {
  const {
    locked = { status: 'REQUESTED' },
    lines = [],
    existingCreditNote = null,
    tenant = { stateCode: 'MH', currency: 'INR' },
    organisation = { stateCode: 'MH', currentExposure: '1000' },
  } = options;

  const update = jest.fn(async (_args: Record<string, unknown>) => ({}));
  const updateMany = jest.fn(async (_args: Record<string, unknown>) => ({ count: 1 }));
  const lineFindMany = jest.fn(async (_args: Record<string, unknown>) => lines);
  const stockCreateMany = jest.fn(async (_args: Record<string, unknown>) => ({ count: 0 }));
  const stockFindFirst = jest.fn(async (_args: Record<string, unknown>) => ({ id: 'stock-1' }));
  const stockUpdateMany = jest.fn(async (_args: Record<string, unknown>) => ({ count: 1 }));
  const ledgerCreate = jest.fn(async (_args: Record<string, unknown>) => ({}));
  const creditNoteFindFirst = jest.fn(async (_args: Record<string, unknown>) => existingCreditNote);
  const creditNoteCreate = jest.fn(async (_args: Record<string, unknown>) => ({ id: 'cn-1' }));
  const creditNoteLineCreateMany = jest.fn(async (_args: Record<string, unknown>) => ({ count: 1 }));
  const executeRaw = jest.fn(async () => 1);
  const queryRaw = jest.fn(async () => [{ last_number: 1 }]);
  const tenantFindFirst = jest.fn(async (_args: Record<string, unknown>) => tenant);
  const organisationFindFirst = jest.fn(async (_args: Record<string, unknown>) => organisation);
  const organisationUpdate = jest.fn(async (_args: Record<string, unknown>) => ({}));
  const organisationUpdateMany = jest.fn(async (_args: Record<string, unknown>) => ({ count: 1 }));

  const tx = {
    returnRequest: { update, updateMany },
    returnRequestLine: { findMany: lineFindMany },
    warehouseStock: {
      createMany: stockCreateMany,
      findFirst: stockFindFirst,
      updateMany: stockUpdateMany,
    },
    stockLedgerEntry: { create: ledgerCreate },
    creditNote: { findFirst: creditNoteFindFirst, create: creditNoteCreate },
    creditNoteLine: { createMany: creditNoteLineCreateMany },
    tenant: { findFirst: tenantFindFirst },
    organisation: { findFirst: organisationFindFirst, update: organisationUpdate, updateMany: organisationUpdateMany },
    $executeRawUnsafe: executeRaw,
    $queryRawUnsafe: queryRaw,
  };

  const transaction = jest.fn(async (fn: (client: unknown) => Promise<unknown>) => fn(tx));
  const lockById = jest.fn(async (_tx: unknown, table: string) => {
    if (table === 'return_request') return locked;
    if (table === 'organisation') return { current_exposure: organisation.currentExposure ?? '1000' };
    return { quantity: '10' };
  });
  const recordInTransaction = jest.fn(async () => undefined);
  const getById = jest.fn(async () => SUMMARY);
  const getDetail = jest.fn(async () => DETAIL);

  const uow = { transaction, lockById } as unknown as ConstructorParameters<
    typeof ReturnAdminService
  >[0];
  const audit = { recordInTransaction } as unknown as ConstructorParameters<
    typeof ReturnAdminService
  >[1];
  const returns = { getById, getDetail } as unknown as ConstructorParameters<
    typeof ReturnAdminService
  >[2];

  return {
    service: new ReturnAdminService(uow, audit, returns),
    update,
    updateMany,
    lineFindMany,
    stockCreateMany,
    stockUpdateMany,
    ledgerCreate,
    creditNoteCreate,
    creditNoteLineCreateMany,
    organisationUpdate,
    organisationUpdateMany,
    executeRaw,
    queryRaw,
    recordInTransaction,
    getById,
    getDetail,
  };
}

describe('ReturnAdminService', () => {
  it('returns not-found for a return outside the tenant', async () => {
    const { service } = makeService({ locked: null });

    await expect(service.approve(TENANT, RETURN, undefined, ACTOR)).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });

  it('rejects deciding a return that is no longer REQUESTED', async () => {
    const { service, update } = makeService({ locked: { status: 'APPROVED' } });

    await expect(service.approve(TENANT, RETURN, undefined, ACTOR)).rejects.toBeInstanceOf(
      ConflictError,
    );
    expect(update).not.toHaveBeenCalled();
  });

  it('approves, records the decider and audits the decision', async () => {
    const { service, update, recordInTransaction, getById } = makeService();

    const result = await service.approve(TENANT, RETURN, 'within window', ACTOR);

    expect(update).toHaveBeenCalledWith({
      where: { id: RETURN },
      data: {
        status: 'APPROVED',
        decidedAt: expect.any(Date),
        decidedBy: ACTOR,
        decisionReason: 'within window',
      },
    });
    expect(recordInTransaction).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        action: 'return.request.approved',
        changes: { status: { from: 'REQUESTED', to: 'APPROVED' } },
        metadata: { reason: 'within window' },
      }),
    );
    expect(getById).toHaveBeenCalledWith(TENANT, RETURN);
    expect(result).toBe(SUMMARY);
  });

  it('approves without a reason and stores a null decision reason', async () => {
    const { service, update, recordInTransaction } = makeService();

    await service.approve(TENANT, RETURN, '  ', ACTOR);

    expect(update).toHaveBeenCalledWith({
      where: { id: RETURN },
      data: {
        status: 'APPROVED',
        decidedAt: expect.any(Date),
        decidedBy: ACTOR,
        decisionReason: null,
      },
    });
    expect(recordInTransaction).toHaveBeenCalledWith(
      expect.anything(),
      expect.not.objectContaining({ metadata: expect.anything() }),
    );
  });

  it('requires a reason to reject', async () => {
    const { service, update } = makeService();

    await expect(service.reject(TENANT, RETURN, '   ', ACTOR)).rejects.toBeInstanceOf(
      ValidationFailedError,
    );
    expect(update).not.toHaveBeenCalled();
  });

  it('rejects with the reason and audits it', async () => {
    const { service, update, recordInTransaction } = makeService();

    await service.reject(TENANT, RETURN, 'outside window', ACTOR);

    expect(update).toHaveBeenCalledWith({
      where: { id: RETURN },
      data: {
        status: 'REJECTED',
        decidedAt: expect.any(Date),
        decidedBy: ACTOR,
        decisionReason: 'outside window',
      },
    });
    expect(recordInTransaction).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        action: 'return.request.rejected',
        metadata: { reason: 'outside window' },
      }),
    );
  });
});

describe('ReturnAdminService — receiving goods', () => {
  it('returns not-found for a return outside the tenant', async () => {
    const { service } = makeService({ locked: null });

    await expect(
      service.receive(TENANT, RETURN, ACTOR, { warehouseId: 'WH-1' }),
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it('refuses to receive a return that is not approved', async () => {
    const { service, stockUpdateMany } = makeService({ locked: { status: 'REQUESTED' } });

    await expect(
      service.receive(TENANT, RETURN, ACTOR, { warehouseId: 'WH-1' }),
    ).rejects.toBeInstanceOf(ConflictError);
    expect(stockUpdateMany).not.toHaveBeenCalled();
  });

  it('refuses a return with no lines rather than receiving nothing', async () => {
    const { service } = makeService({ locked: { status: 'APPROVED' }, lines: [] });

    await expect(
      service.receive(TENANT, RETURN, ACTOR, { warehouseId: 'WH-1' }),
    ).rejects.toBeInstanceOf(BusinessRuleViolationError);
  });

  it('increments stock, writes a RETURN ledger entry and moves to RECEIVED', async () => {
    const {
      service,
      stockCreateMany,
      stockUpdateMany,
      ledgerCreate,
      updateMany,
      recordInTransaction,
      getDetail,
    } = makeService({
      locked: { status: 'APPROVED' },
      lines: [
        { productId: 'p-1', quantity: new Prisma.Decimal(2) },
        { productId: 'p-2', quantity: new Prisma.Decimal('0.5') },
      ],
    });

    const result = await service.receive(TENANT, RETURN, ACTOR, { warehouseId: 'WH-1' });

    expect(stockCreateMany).toHaveBeenCalledTimes(2);
    expect(stockCreateMany.mock.calls[0]?.[0]).toMatchObject({
      data: [{ tenantId: TENANT, productId: 'p-1', warehouseId: 'WH-1' }],
      skipDuplicates: true,
    });

    const firstUpdate = stockUpdateMany.mock.calls[0]?.[0] as {
      data: { quantity: Prisma.Decimal };
    };
    expect(firstUpdate.data.quantity.toString()).toBe('12');
    const secondUpdate = stockUpdateMany.mock.calls[1]?.[0] as {
      data: { quantity: Prisma.Decimal };
    };
    expect(secondUpdate.data.quantity.toString()).toBe('10.5');

    expect(ledgerCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({
        tenantId: TENANT,
        productId: 'p-1',
        warehouseId: 'WH-1',
        movementType: 'RETURN',
        referenceType: 'RETURN',
        referenceId: RETURN,
        actorId: ACTOR,
      }),
    });
    expect(updateMany).toHaveBeenCalledWith({
      where: { id: RETURN },
      data: expect.objectContaining({
        status: 'RECEIVED',
        receivedBy: ACTOR,
        receivedWarehouseId: 'WH-1',
      }),
    });
    expect(recordInTransaction).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        action: 'return.received',
        changes: { status: { from: 'APPROVED', to: 'RECEIVED' } },
        metadata: { warehouseId: 'WH-1', lineCount: 2 },
      }),
    );
    expect(getDetail).toHaveBeenCalledWith(TENANT, RETURN);
    expect(result).toBe(DETAIL);
  });
});

describe('ReturnAdminService — crediting a received return', () => {
  const lines = [
    {
      productId: 'p-1',
      hsnCode: '30049099',
      taxRate: new Prisma.Decimal(12),
      quantity: new Prisma.Decimal(1),
      taxableValue: new Prisma.Decimal(100),
      description: 'Dolo 650mg',
    },
  ];

  function lockedReceived() {
    return {
      status: 'RECEIVED',
      organisation_id: ORG,
      invoice_id: 'inv-1',
      reason: 'DAMAGED',
    };
  }

  it('refuses a return that has not been received', async () => {
    const { service } = makeService({ locked: { status: 'APPROVED' } });

    await expect(service.issueCreditNote(TENANT, RETURN, ACTOR, {})).rejects.toBeInstanceOf(
      ConflictError,
    );
  });

  it('refuses a second credit note for the same return', async () => {
    const { service } = makeService({
      locked: lockedReceived(),
      existingCreditNote: { creditNoteNumber: 'CN/2026-27/000001' },
    });

    await expect(service.issueCreditNote(TENANT, RETURN, ACTOR, {})).rejects.toBeInstanceOf(
      ConflictError,
    );
  });

  it('fails closed when the tenant has no state code', async () => {
    const { service } = makeService({
      locked: lockedReceived(),
      lines,
      tenant: { stateCode: null, currency: 'INR' },
    });

    await expect(service.issueCreditNote(TENANT, RETURN, ACTOR, {})).rejects.toBeInstanceOf(
      BusinessRuleViolationError,
    );
  });

  it('fails closed when the buyer has no state code', async () => {
    const { service } = makeService({
      locked: lockedReceived(),
      lines,
      organisation: { stateCode: null },
    });

    await expect(service.issueCreditNote(TENANT, RETURN, ACTOR, {})).rejects.toBeInstanceOf(
      BusinessRuleViolationError,
    );
  });

  it('issues a gapless CN note from the snapshot, then marks the return CREDITED', async () => {
    const {
      service,
      creditNoteCreate,
      creditNoteLineCreateMany,
      updateMany,
      organisationUpdateMany,
      recordInTransaction,
      getDetail,
    } = makeService({ locked: lockedReceived(), lines });

    const result = await service.issueCreditNote(TENANT, RETURN, ACTOR, {});

    const data = creditNoteCreate.mock.calls[0]?.[0]?.data as {
      creditNoteNumber: string;
      gstType: string;
      status: string;
      reason: string;
      total: Prisma.Decimal;
      cgst: Prisma.Decimal;
      sgst: Prisma.Decimal;
      taxableAmount: Prisma.Decimal;
    };
    expect(data.creditNoteNumber).toBe('CN/2026-27/000001');
    expect(data.gstType).toBe('CGST_SGST');
    expect(data.status).toBe('ISSUED');
    expect(data.reason).toBe('DAMAGED');
    expect(data.taxableAmount.toString()).toBe('100');
    expect(data.cgst.toString()).toBe('6');
    expect(data.sgst.toString()).toBe('6');
    expect(data.total.toString()).toBe('112');

    expect(organisationUpdateMany).toHaveBeenCalledWith({
      where: { id: ORG, tenantId: TENANT },
      data: { currentExposure: '888' },
    });

    const lineData = creditNoteLineCreateMany.mock.calls[0]?.[0]?.data as readonly {
      cgst: Prisma.Decimal;
      sgst: Prisma.Decimal;
      lineTotal: Prisma.Decimal;
    }[];
    expect(lineData[0]?.cgst.toString()).toBe('6');
    expect(lineData[0]?.sgst.toString()).toBe('6');
    expect(lineData[0]?.lineTotal.toString()).toBe('112');

    expect(updateMany).toHaveBeenCalledWith({
      where: { id: RETURN },
      data: expect.objectContaining({ status: 'CREDITED', creditedBy: ACTOR }),
    });
    expect(recordInTransaction).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        action: 'return.credited',
        changes: { status: { from: 'RECEIVED', to: 'CREDITED' } },
        metadata: expect.objectContaining({ creditNoteNumber: 'CN/2026-27/000001' }),
      }),
    );
    expect(getDetail).toHaveBeenCalledWith(TENANT, RETURN);
    expect(result).toBe(DETAIL);
  });
});
