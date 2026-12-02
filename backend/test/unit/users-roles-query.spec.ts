import { RoleQueryService } from '../../src/modules/iam/application/role-query.service';
import { UserQueryService } from '../../src/modules/iam/application/user-query.service';

/**
 * The B2 directory readers are pinned at the Prisma seam: both must scope to
 * the tenant, translate each filter into a `where`, page deterministically and
 * map only safe fields to the wire. A stub cannot prove the SQL runs against the
 * right table, but it can prove the two things that matter most here — that the
 * tenant filter is never dropped and that no secret column is selected.
 */

const TENANT = '11111111-1111-1111-1111-111111111111';
const ORG = '22222222-2222-2222-2222-222222222222';

function userRow(overrides: Record<string, unknown> = {}) {
  return {
    id: '33333333-3333-3333-3333-333333333333',
    tenantId: TENANT,
    email: 'asha@example.test',
    phone: '+919876543210',
    fullName: 'Asha Patel',
    status: 'ACTIVE',
    organisationId: ORG,
    mfaEnabled: true,
    lastLoginAt: new Date('2026-11-29T09:00:00.000Z'),
    createdAt: new Date('2026-11-30T10:20:30.000Z'),
    roles: [{ role: { code: 'PHARMACIST' } }, { role: { code: 'BUYER_ADMIN' } }],
    ...overrides,
  };
}

function roleRow(overrides: Record<string, unknown> = {}) {
  return {
    id: '44444444-4444-4444-4444-444444444444',
    tenantId: TENANT,
    code: 'PHARMACIST',
    name: 'Pharmacist',
    description: 'Verifies prescriptions',
    isSystem: true,
    createdAt: new Date('2026-11-30T10:20:30.000Z'),
    capabilities: [{ capability: 'prescription:read' }, { capability: 'user:read' }],
    _count: { users: 3 },
    ...overrides,
  };
}

function makeUserService(rows = [userRow()], total = rows.length) {
  const findMany = jest.fn(async (_args: Record<string, unknown>) => rows);
  const count = jest.fn(async (_args: Record<string, unknown>) => total);
  const prisma = { user: { findMany, count } } as unknown as ConstructorParameters<
    typeof UserQueryService
  >[0];
  return { service: new UserQueryService(prisma), findMany, count };
}

function makeRoleService(rows = [roleRow()], total = rows.length) {
  const findMany = jest.fn(async (_args: Record<string, unknown>) => rows);
  const count = jest.fn(async (_args: Record<string, unknown>) => total);
  const prisma = { role: { findMany, count } } as unknown as ConstructorParameters<
    typeof RoleQueryService
  >[0];
  return { service: new RoleQueryService(prisma), findMany, count };
}

describe('UserQueryService', () => {
  it('scopes to the tenant, applies every filter and pages newest first', async () => {
    const { service, findMany, count } = makeUserService();

    await service.list(TENANT, {
      search: 'asha',
      status: 'ACTIVE',
      role: 'PHARMACIST',
      organisationId: ORG,
      page: 3,
      pageSize: 10,
    });

    expect(findMany).toHaveBeenCalledTimes(1);
    expect(findMany.mock.calls[0]?.[0]).toMatchObject({
      where: {
        tenantId: TENANT,
        OR: [
          { fullName: { contains: 'asha', mode: 'insensitive' } },
          { email: { contains: 'asha', mode: 'insensitive' } },
          { phone: { contains: 'asha', mode: 'insensitive' } },
        ],
        status: 'ACTIVE',
        roles: { some: { role: { code: 'PHARMACIST' } } },
        organisationId: ORG,
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: 20,
      take: 10,
    });
    expect(count).toHaveBeenCalledWith({
      where: expect.objectContaining({ tenantId: TENANT }),
    });
  });

  it('selects only identity and status columns, never credentials', async () => {
    const { service, findMany } = makeUserService();

    await service.list(TENANT, {});

    const select = findMany.mock.calls[0]?.[0]?.select as Record<string, unknown>;
    expect(select).toMatchObject({
      id: true,
      email: true,
      fullName: true,
      status: true,
      mfaEnabled: true,
    });
    for (const secret of [
      'passwordHash',
      'mfaSecret',
      'mfaRecoveryCodes',
      'failedLoginAttempts',
      'lockedUntil',
    ]) {
      expect(select).not.toHaveProperty(secret);
    }
  });

  it('keeps the tenant filter when no other filter is supplied', async () => {
    const { service, findMany } = makeUserService();

    await service.list(TENANT, {});

    expect(findMany.mock.calls[0]?.[0]?.where).toEqual({ tenantId: TENANT });
  });

  it('maps roles and ISO timestamps without leaking secret fields', async () => {
    const { service } = makeUserService();
    const page = await service.list(TENANT, {});
    const first = page.data[0];

    expect(first?.roles).toEqual(['BUYER_ADMIN', 'PHARMACIST']);
    expect(first?.createdAt).toBe('2026-11-30T10:20:30.000Z');
    expect(first?.lastLoginAt).toBe('2026-11-29T09:00:00.000Z');
    expect(first).not.toHaveProperty('passwordHash');
    expect(first).not.toHaveProperty('mfaSecret');
    expect(page.meta).toEqual({
      page: 1,
      pageSize: 25,
      total: 1,
      totalPages: 1,
      hasNext: false,
      hasPrev: false,
    });
  });

  it('formats a null last-login as null rather than an epoch date', async () => {
    const { service } = makeUserService([userRow({ lastLoginAt: null })]);

    expect((await service.list(TENANT, {})).data[0]?.lastLoginAt).toBeNull();
  });

  it('never exposes a write method', () => {
    const service = makeUserService().service;
    expect(Object.getOwnPropertyNames(Object.getPrototypeOf(service))).toEqual([
      'constructor',
      'list',
      'getById',
    ]);
  });
});

describe('RoleQueryService', () => {
  it('scopes to the tenant, applies the search and pages alphabetically', async () => {
    const { service, findMany, count } = makeRoleService();

    await service.list(TENANT, { search: 'pharma', page: 2, pageSize: 10 });

    expect(findMany.mock.calls[0]?.[0]).toMatchObject({
      where: {
        tenantId: TENANT,
        OR: [
          { code: { contains: 'pharma', mode: 'insensitive' } },
          { name: { contains: 'pharma', mode: 'insensitive' } },
        ],
      },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
      skip: 10,
      take: 10,
    });
    expect(count).toHaveBeenCalledWith({
      where: expect.objectContaining({ tenantId: TENANT }),
    });
  });

  it('keeps the tenant filter when no other filter is supplied', async () => {
    const { service, findMany } = makeRoleService();

    await service.list(TENANT, {});

    expect(findMany.mock.calls[0]?.[0]?.where).toEqual({ tenantId: TENANT });
  });

  it('maps capabilities, grant count and ISO timestamps', async () => {
    const { service } = makeRoleService();
    const first = (await service.list(TENANT, {})).data[0];

    expect(first?.capabilities).toEqual(['prescription:read', 'user:read']);
    expect(first?.userCount).toBe(3);
    expect(first?.createdAt).toBe('2026-11-30T10:20:30.000Z');
  });

  it('never exposes a write method', () => {
    const service = makeRoleService().service;
    expect(Object.getOwnPropertyNames(Object.getPrototypeOf(service))).toEqual([
      'constructor',
      'list',
      'getById',
    ]);
  });
});
