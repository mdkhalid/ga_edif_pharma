import type { UserSummary } from '@medichain/shared-types';

import {
  BusinessRuleViolationError,
  ConflictError,
  NotFoundError,
  ValidationFailedError,
} from '../../src/common/exceptions/domain.exception';
import { UserAdminService } from '../../src/modules/iam/application/user-admin.service';

const TENANT = '11111111-1111-1111-1111-111111111111';
const USER = '33333333-3333-3333-3333-333333333333';
const ACTOR = '44444444-4444-4444-4444-444444444444';
const ROLE = '55555555-5555-5555-5555-555555555555';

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

interface Options {
  readonly locked?: { status: string } | null;
  readonly inviteExisting?: { id: string } | null;
  readonly organisation?: { id: string } | null;
  readonly roles?: Array<{ id: string }>;
  readonly userExists?: { id: string } | null;
  readonly roleExists?: { id: string } | null;
  readonly grantExisting?: { id: string } | null;
  readonly deletedCount?: number;
  readonly deliveryFails?: boolean;
}

function makeService(options: Options = {}) {
  const {
    locked = { status: 'ACTIVE' },
    inviteExisting = null,
    organisation = { id: 'org-1' },
    roles = [{ id: ROLE }],
    userExists = null,
    roleExists = { id: ROLE },
    grantExisting = null,
    deletedCount = 1,
    deliveryFails = false,
  } = options;

  const update = jest.fn(async () => ({}));
  const userFindFirst = jest.fn(async () => inviteExisting ?? userExists);
  const orgFindFirst = jest.fn(async () => organisation);
  const roleFindMany = jest.fn(async () => roles);
  const roleFindFirst = jest.fn(async () => roleExists);
  const userCreate = jest.fn(async () => ({ id: USER }));
  const createMany = jest.fn(async () => ({ count: 1 }));
  const userRoleFindFirst = jest.fn(async () => grantExisting);
  const userRoleCreate = jest.fn(async () => ({}));
  const deleteMany = jest.fn(async () => ({ count: deletedCount }));

  const tx = {
    user: { update, findFirst: userFindFirst, create: userCreate },
    organisation: { findFirst: orgFindFirst },
    role: { findMany: roleFindMany, findFirst: roleFindFirst },
    userRole: {
      createMany,
      findFirst: userRoleFindFirst,
      create: userRoleCreate,
      deleteMany,
    },
  };

  const transaction = jest.fn(async (fn: (client: unknown) => Promise<unknown>) => fn(tx));
  const lockById = jest.fn(async () => locked);
  const recordInTransaction = jest.fn(async () => undefined);
  const revokeAllForUser = jest.fn(async () => 3);
  const invalidateGrantsForUsers = jest.fn(async () => 2);
  const getById = jest.fn(async () => SUMMARY);
  const hashUnknown = jest.fn(async () => 'argon2-hash');
  const issue = deliveryFails
    ? jest.fn(async () => Promise.reject(new Error('smtp unreachable')))
    : jest.fn(async () => ({ code: '123456', expiresAt: new Date() }));

  const uow = { transaction, lockById } as unknown as ConstructorParameters<
    typeof UserAdminService
  >[0];
  const audit = { recordInTransaction } as unknown as ConstructorParameters<
    typeof UserAdminService
  >[1];
  const sessions = { revokeAllForUser, invalidateGrantsForUsers } as unknown as ConstructorParameters<
    typeof UserAdminService
  >[2];
  const users = { getById } as unknown as ConstructorParameters<typeof UserAdminService>[3];
  const passwords = { hashUnknown } as unknown as ConstructorParameters<
    typeof UserAdminService
  >[4];
  const otp = { issue } as unknown as ConstructorParameters<typeof UserAdminService>[5];

  return {
    service: new UserAdminService(uow, audit, sessions, users, passwords, otp),
    transaction,
    lockById,
    update,
    userFindFirst,
    userCreate,
    createMany,
    roleFindMany,
    userRoleCreate,
    deleteMany,
    recordInTransaction,
    revokeAllForUser,
    invalidateGrantsForUsers,
    getById,
    hashUnknown,
    issue,
  };
}

describe('UserAdminService — account status', () => {
  it('refuses to deactivate the caller own account before touching the database', async () => {
    const { service, transaction } = makeService();

    await expect(service.deactivate(TENANT, ACTOR, ACTOR)).rejects.toBeInstanceOf(
      BusinessRuleViolationError,
    );
    expect(transaction).not.toHaveBeenCalled();
  });

  it('returns not-found for a user outside the tenant', async () => {
    const { service } = makeService({ locked: null });

    await expect(service.deactivate(TENANT, USER, ACTOR)).rejects.toBeInstanceOf(NotFoundError);
  });

  it('rejects deactivating an already deactivated account', async () => {
    const { service, update } = makeService({ locked: { status: 'DEACTIVATED' } });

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
      locked: { status: 'DEACTIVATED' },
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
    const { service } = makeService({ locked: { status: 'ACTIVE' } });

    await expect(service.reactivate(TENANT, USER)).rejects.toBeInstanceOf(ConflictError);
  });

  it('rejects reactivating an unverified account', async () => {
    const { service } = makeService({ locked: { status: 'PENDING_VERIFICATION' } });

    await expect(service.reactivate(TENANT, USER)).rejects.toBeInstanceOf(
      BusinessRuleViolationError,
    );
  });
});

describe('UserAdminService — invite', () => {
  it('requires an email or phone', async () => {
    const { service, transaction } = makeService();

    await expect(
      service.invite(TENANT, { fullName: 'Asha', roleIds: [ROLE] }),
    ).rejects.toBeInstanceOf(ValidationFailedError);
    expect(transaction).not.toHaveBeenCalled();
  });

  it('rejects a duplicate contact within the tenant', async () => {
    const { service } = makeService({ inviteExisting: { id: 'existing' } });

    await expect(
      service.invite(TENANT, { email: 'asha@example.test', fullName: 'Asha', roleIds: [ROLE] }),
    ).rejects.toBeInstanceOf(ConflictError);
  });

  it('rejects a role that is not in this tenant', async () => {
    const { service } = makeService({ roles: [] });

    await expect(
      service.invite(TENANT, { email: 'asha@example.test', fullName: 'Asha', roleIds: [ROLE] }),
    ).rejects.toBeInstanceOf(BusinessRuleViolationError);
  });

  it('creates a pending account, assigns roles, audits and issues a claim code', async () => {
    const {
      service,
      userCreate,
      createMany,
      recordInTransaction,
      hashUnknown,
      issue,
      getById,
    } = makeService();

    const result = await service.invite(TENANT, {
      email: 'Asha@Example.test',
      phone: '+91 98765 43210',
      fullName: ' Asha Rao ',
      organisationId: 'org-1',
      roleIds: [ROLE, ROLE],
    });

    expect(hashUnknown).toHaveBeenCalled();
    expect(userCreate).toHaveBeenCalledWith({
      data: {
        tenantId: TENANT,
        organisationId: 'org-1',
        email: 'asha@example.test',
        phone: '+919876543210',
        fullName: 'Asha Rao',
        passwordHash: 'argon2-hash',
        status: 'PENDING_VERIFICATION',
      },
      select: { id: true },
    });
    expect(createMany).toHaveBeenCalledWith({ data: [{ userId: USER, roleId: ROLE }] });
    expect(recordInTransaction).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ action: 'user.invited', entityId: USER }),
    );
    // Email wins over phone when both are supplied, so the code lands in a
    // mailbox the invitee can read on any device.
    expect(issue).toHaveBeenCalledWith(
      expect.objectContaining({ destination: 'asha@example.test', userId: USER, tenantId: TENANT }),
    );
    expect(getById).toHaveBeenCalledWith(TENANT, USER);
    expect(result).toBe(SUMMARY);
  });

  it('still returns the created account when the claim code cannot be delivered', async () => {
    const { service, getById } = makeService({ deliveryFails: true });

    const result = await service.invite(TENANT, {
      email: 'asha@example.test',
      fullName: 'Asha',
      roleIds: [ROLE],
    });

    expect(result).toBe(SUMMARY);
    expect(getById).toHaveBeenCalledWith(TENANT, USER);
  });
});

describe('UserAdminService — role assignment', () => {
  it('refuses to change the caller own roles', async () => {
    const { service, transaction } = makeService();

    await expect(service.grantRole(TENANT, ACTOR, ROLE, ACTOR)).rejects.toBeInstanceOf(
      BusinessRuleViolationError,
    );
    expect(transaction).not.toHaveBeenCalled();
  });

  it('rejects a duplicate grant', async () => {
    const { service, userRoleCreate } = makeService({
      userExists: { id: USER },
      grantExisting: { id: 'existing' },
    });

    await expect(service.grantRole(TENANT, USER, ROLE, ACTOR)).rejects.toBeInstanceOf(
      ConflictError,
    );
    expect(userRoleCreate).not.toHaveBeenCalled();
  });

  it('grants, audits and invalidates the session grants', async () => {
    const { service, userRoleCreate, recordInTransaction, invalidateGrantsForUsers, getById } =
      makeService({ userExists: { id: USER } });

    const result = await service.grantRole(TENANT, USER, ROLE, ACTOR);

    expect(userRoleCreate).toHaveBeenCalledWith({ data: { userId: USER, roleId: ROLE } });
    expect(recordInTransaction).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ action: 'user.role.granted', metadata: { roleId: ROLE } }),
    );
    expect(invalidateGrantsForUsers).toHaveBeenCalledWith([USER]);
    expect(getById).toHaveBeenCalledWith(TENANT, USER);
    expect(result).toBe(SUMMARY);
  });

  it('revokes, audits and invalidates when the grant existed', async () => {
    const { service, deleteMany, recordInTransaction, invalidateGrantsForUsers } = makeService({
      userExists: { id: USER },
      deletedCount: 1,
    });

    await service.revokeRole(TENANT, USER, ROLE, ACTOR);

    expect(deleteMany).toHaveBeenCalledWith({ where: { userId: USER, roleId: ROLE } });
    expect(recordInTransaction).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ action: 'user.role.revoked' }),
    );
    expect(invalidateGrantsForUsers).toHaveBeenCalledWith([USER]);
  });

  it('does not audit or invalidate a revoke that removed nothing', async () => {
    const { service, recordInTransaction, invalidateGrantsForUsers } = makeService({
      userExists: { id: USER },
      deletedCount: 0,
    });

    await service.revokeRole(TENANT, USER, ROLE, ACTOR);

    expect(recordInTransaction).not.toHaveBeenCalled();
    expect(invalidateGrantsForUsers).not.toHaveBeenCalled();
  });
});
