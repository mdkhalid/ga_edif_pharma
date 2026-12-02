import type { ReturnRequestSummary } from '@medichain/shared-types';

import {
  ConflictError,
  NotFoundError,
  ValidationFailedError,
} from '../../src/common/exceptions/domain.exception';
import { ReturnAdminService } from '../../src/modules/returns/application/return-admin.service';

const TENANT = '11111111-1111-1111-1111-111111111111';
const RETURN = '33333333-3333-3333-3333-333333333333';
const ACTOR = '44444444-4444-4444-4444-444444444444';

const SUMMARY: ReturnRequestSummary = {
  id: RETURN,
  tenantId: TENANT,
  organisationId: 'org-1',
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

function makeService(options: { locked?: { status: string } | null } = {}) {
  const { locked = { status: 'REQUESTED' } } = options;

  const update = jest.fn(async (_args: Record<string, unknown>) => ({}));
  const tx = { returnRequest: { update } };
  const transaction = jest.fn(async (fn: (client: unknown) => Promise<unknown>) => fn(tx));
  const lockById = jest.fn(async () => locked);
  const recordInTransaction = jest.fn(async () => undefined);
  const getById = jest.fn(async () => SUMMARY);

  const uow = { transaction, lockById } as unknown as ConstructorParameters<
    typeof ReturnAdminService
  >[0];
  const audit = { recordInTransaction } as unknown as ConstructorParameters<
    typeof ReturnAdminService
  >[1];
  const returns = { getById } as unknown as ConstructorParameters<typeof ReturnAdminService>[2];

  return {
    service: new ReturnAdminService(uow, audit, returns),
    update,
    recordInTransaction,
    getById,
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
