import type { RoleSummary } from '@medichain/shared-types';

import {
  BusinessRuleViolationError,
  NotFoundError,
} from '../../src/common/exceptions/domain.exception';
import { RoleAdminService } from '../../src/modules/iam/application/role-admin.service';

const TENANT = '11111111-1111-1111-1111-111111111111';
const ROLE = '55555555-5555-5555-5555-555555555555';
const USER_A = '66666666-6666-6666-6666-666666666666';
const USER_B = '77777777-7777-7777-7777-777777777777';

const SUMMARY: RoleSummary = {
  id: ROLE,
  tenantId: TENANT,
  code: 'REGIONAL_MANAGER',
  name: 'Regional Manager',
  description: null,
  isSystem: false,
  capabilities: ['report:read'],
  userCount: 2,
  createdAt: '2026-12-02T09:00:00.000Z',
};

function makeService(options: {
  locked?: { is_system: boolean } | null;
  deletedCount?: number;
} = {}) {
  const { locked = { is_system: false }, deletedCount = 1 } = options;

  const upsert = jest.fn(async () => ({}));
  const deleteMany = jest.fn(async () => ({ count: deletedCount }));
  const findUserRoles = jest.fn(async () => [{ userId: USER_A }, { userId: USER_B }]);
  const tx = {
    roleCapability: { upsert, deleteMany },
    userRole: { findMany: findUserRoles },
  };
  const transaction = jest.fn(async (fn: (client: unknown) => Promise<unknown>) => fn(tx));
  const lockById = jest.fn(async () => locked);
  const recordInTransaction = jest.fn(async () => undefined);
  const invalidateRole = jest.fn(async () => undefined);
  const invalidateGrantsForUsers = jest.fn(async () => 2);
  const getById = jest.fn(async () => SUMMARY);

  const uow = { transaction, lockById } as unknown as ConstructorParameters<
    typeof RoleAdminService
  >[0];
  const audit = { recordInTransaction } as unknown as ConstructorParameters<
    typeof RoleAdminService
  >[1];
  const roleResolver = { invalidateRole } as unknown as ConstructorParameters<
    typeof RoleAdminService
  >[2];
  const sessions = { invalidateGrantsForUsers } as unknown as ConstructorParameters<
    typeof RoleAdminService
  >[3];
  const roles = { getById } as unknown as ConstructorParameters<typeof RoleAdminService>[4];

  return {
    service: new RoleAdminService(uow, audit, roleResolver, sessions, roles),
    transaction,
    upsert,
    deleteMany,
    recordInTransaction,
    invalidateRole,
    invalidateGrantsForUsers,
    getById,
  };
}

describe('RoleAdminService', () => {
  it('refuses an unknown capability before touching the database', async () => {
    const { service, transaction } = makeService();

    await expect(service.grant(TENANT, ROLE, 'not:a-capability')).rejects.toBeInstanceOf(
      BusinessRuleViolationError,
    );
    expect(transaction).not.toHaveBeenCalled();
  });

  it('returns not-found for a role outside the tenant', async () => {
    const { service } = makeService({ locked: null });

    await expect(service.grant(TENANT, ROLE, 'report:read')).rejects.toBeInstanceOf(NotFoundError);
  });

  it('refuses to edit a system role and touches nothing', async () => {
    const { service, upsert } = makeService({ locked: { is_system: true } });

    await expect(service.grant(TENANT, ROLE, 'report:read')).rejects.toBeInstanceOf(
      BusinessRuleViolationError,
    );
    expect(upsert).not.toHaveBeenCalled();
  });

  it('grants, audits, invalidates both caches and returns the role', async () => {
    const { service, upsert, recordInTransaction, invalidateRole, invalidateGrantsForUsers, getById } =
      makeService();

    const result = await service.grant(TENANT, ROLE, 'report:read');

    expect(upsert).toHaveBeenCalledWith({
      where: { roleId_capability: { roleId: ROLE, capability: 'report:read' } },
      create: { roleId: ROLE, capability: 'report:read' },
      update: {},
    });
    expect(recordInTransaction).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        action: 'role.capability.granted',
        entityId: ROLE,
        metadata: { capability: 'report:read' },
      }),
    );
    expect(invalidateRole).toHaveBeenCalledWith(ROLE);
    expect(invalidateGrantsForUsers).toHaveBeenCalledWith([USER_A, USER_B]);
    expect(getById).toHaveBeenCalledWith(TENANT, ROLE);
    expect(result).toBe(SUMMARY);
  });

  it('revokes and audits when a grant existed', async () => {
    const { service, deleteMany, recordInTransaction, invalidateRole } = makeService({
      deletedCount: 1,
    });

    await service.revoke(TENANT, ROLE, 'report:read');

    expect(deleteMany).toHaveBeenCalledWith({
      where: { roleId: ROLE, capability: 'report:read' },
    });
    expect(recordInTransaction).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ action: 'role.capability.revoked' }),
    );
    expect(invalidateRole).toHaveBeenCalledWith(ROLE);
  });

  it('does not audit a revoke that removed nothing, but still invalidates the cache', async () => {
    const { service, recordInTransaction, invalidateRole, invalidateGrantsForUsers } = makeService({
      deletedCount: 0,
    });

    await service.revoke(TENANT, ROLE, 'report:read');

    expect(recordInTransaction).not.toHaveBeenCalled();
    expect(invalidateRole).toHaveBeenCalledWith(ROLE);
    expect(invalidateGrantsForUsers).toHaveBeenCalledWith([USER_A, USER_B]);
  });
});
