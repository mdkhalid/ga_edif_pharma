import type { UserSummary } from '@medichain/shared-types';

import {
  BusinessRuleViolationError,
  ConflictError,
  NotFoundError,
} from '../../src/common/exceptions/domain.exception';
import { UserAdminService } from '../../src/modules/iam/application/user-admin.service';

const TENANT = '11111111-1111-1111-1111-111111111111';
const USER = '33333333-3333-3333-3333-333333333333';
const ACTOR = '44444444-4444-4444-4444-444444444444';

const SUMMARY: UserSummary = {
  id: USER,
  tenantId: TENANT,
  email: 'buyer@example.test',
  phone: null,
  fullName: 'Buyer One',
  status: 'DEACTIVATED',
  organisationId: null,
  roles: [],
  mfaEnabled: false,
  lastLoginAt: null,
  createdAt: '2026-12-02T09:00:00.000Z',
};

function makeService(locked: { status: string } | null = { status: 'ACTIVE' }) {
  const update = jest.fn(async (_args: Record<string, unknown>) => ({}));
  const tx = { user: { update } };
  const transaction = jest.fn(async (fn: (client: unknown) => Promise<unknown>) => fn(tx));
  const lockById = jest.fn(async () => locked);
  const recordInTransaction = jest.fn(async () => undefined);
  const revokeAllForUser = jest.fn(async () => 3);
  const getById = jest.fn(async () => SUMMARY);

  const uow = { transaction, lockById } as unknown as ConstructorParameters<
    typeof UserAdminService
  >[0];
  const audit = { recordInTransaction } as unknown as ConstructorParameters<
    typeof UserAdminService
  >[1];
  const sessions = { revokeAllForUser } as unknown as ConstructorParameters<
    typeof UserAdminService
  >[2];
  const users = { getById } as unknown as ConstructorParameters<typeof UserAdminService>[3];

  return {
    service: new UserAdminService(uow, audit, sessions, users),
    transaction,
    lockById,
    update,
    recordInTransaction,
    revokeAllForUser,
    getById,
  };
}

describe('UserAdminService', () => {
  it('refuses to deactivate the caller own account before touching the database', async () => {
    const { service, transaction } = makeService();

    await expect(service.deactivate(TENANT, ACTOR, ACTOR)).rejects.toBeInstanceOf(
      BusinessRuleViolationError,
    );
    expect(transaction).not.toHaveBeenCalled();
  });

  it('returns not-found for a user outside the tenant', async () => {
    const { service } = makeService(null);

    await expect(service.deactivate(TENANT, USER, ACTOR)).rejects.toBeInstanceOf(NotFoundError);
  });

  it('rejects deactivating an already deactivated account', async () => {
    const { service, update } = makeService({ status: 'DEACTIVATED' });

    await expect(service.deactivate(TENANT, USER, ACTOR)).rejects.toBeInstanceOf(ConflictError);
    expect(update).not.toHaveBeenCalled();
  });

  it('deactivates, audits the transition and revokes every session', async () => {
    const { service, update, recordInTransaction, revokeAllForUser, getById } = makeService();

    const result = await service.deactivate(TENANT, USER, ACTOR);

    expect(update).toHaveBeenCalledWith({
      where: { id: USER },
      data: { status: 'DEACTIVATED' },
    });
    expect(recordInTransaction).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        action: 'user.deactivated',
        entity: 'User',
        entityId: USER,
        changes: { status: { from: 'ACTIVE', to: 'DEACTIVATED' } },
      }),
    );
    expect(revokeAllForUser).toHaveBeenCalledWith(USER, 'ADMIN_FORCED');
    expect(getById).toHaveBeenCalledWith(TENANT, USER);
    expect(result).toBe(SUMMARY);
  });

  it('reactivates a deactivated account without touching sessions', async () => {
    const { service, update, recordInTransaction, revokeAllForUser } = makeService({
      status: 'DEACTIVATED',
    });

    await service.reactivate(TENANT, USER);

    expect(update).toHaveBeenCalledWith({ where: { id: USER }, data: { status: 'ACTIVE' } });
    expect(recordInTransaction).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ action: 'user.reactivated' }),
    );
    expect(revokeAllForUser).not.toHaveBeenCalled();
  });

  it('rejects reactivating an account that is already active', async () => {
    const { service } = makeService({ status: 'ACTIVE' });

    await expect(service.reactivate(TENANT, USER)).rejects.toBeInstanceOf(ConflictError);
  });

  it('rejects reactivating an unverified account', async () => {
    const { service } = makeService({ status: 'PENDING_VERIFICATION' });

    await expect(service.reactivate(TENANT, USER)).rejects.toBeInstanceOf(
      BusinessRuleViolationError,
    );
  });
});
