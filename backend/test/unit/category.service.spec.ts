import type { CategorySummary } from '@medichain/shared-types';

import { NotFoundError } from '../../src/common/exceptions/domain.exception';
import { CategoryService } from '../../src/modules/catalog/application/category.service';

const TENANT = '11111111-1111-1111-1111-111111111111';
const CATEGORY = '33333333-3333-3333-3333-333333333333';
const ACTOR = '44444444-4444-4444-4444-444444444444';

const SUMMARY: CategorySummary = {
  id: CATEGORY,
  tenantId: TENANT,
  name: 'Analgesics',
  description: null,
  productCount: 2,
  createdAt: '2026-12-02T09:00:00.000Z',
};

function categoryRow(overrides: Record<string, unknown> = {}) {
  return {
    id: CATEGORY,
    tenantId: TENANT,
    name: 'Analgesics',
    description: null,
    createdAt: new Date('2026-12-02T09:00:00.000Z'),
    _count: { products: 2 },
    ...overrides,
  };
}

function makeService(options: { existing?: { id: string; name: string } | null; deletedCount?: number } = {}) {
  const { existing = { id: CATEGORY, name: 'Analgesics' }, deletedCount = 1 } = options;

  const findMany = jest.fn(async (_args: Record<string, unknown>) => [categoryRow()]);
  const count = jest.fn(async (_args: Record<string, unknown>) => 1);
  const findSummary = jest.fn(async (_args: Record<string, unknown>) => categoryRow());
  const txFindFirst = jest.fn(async (_args: Record<string, unknown>) => existing);
  const create = jest.fn(async (_args: Record<string, unknown>) => ({ id: CATEGORY }));
  const updateMany = jest.fn(async (_args: Record<string, unknown>) => ({ count: 1 }));
  const deleteMany = jest.fn(async (_args: Record<string, unknown>) => ({ count: deletedCount }));

  const tx = {
    category: { findFirst: txFindFirst, create, updateMany, deleteMany },
  };
  const transaction = jest.fn(async (fn: (client: unknown) => Promise<unknown>) => fn(tx));
  const recordInTransaction = jest.fn(async () => undefined);

  const prisma = {
    category: { findMany, count, findFirst: findSummary },
  } as unknown as ConstructorParameters<typeof CategoryService>[0];
  const uow = { transaction } as unknown as ConstructorParameters<typeof CategoryService>[1];
  const audit = { recordInTransaction } as unknown as ConstructorParameters<typeof CategoryService>[2];

  return {
    service: new CategoryService(prisma, uow, audit),
    findMany,
    count,
    create,
    updateMany,
    deleteMany,
    recordInTransaction,
  };
}

describe('CategoryService', () => {
  it('scopes to the tenant, searches by name and pages alphabetically', async () => {
    const { service, findMany, count } = makeService();

    const page = await service.list(TENANT, { search: 'analg', page: 2, pageSize: 10 });

    expect(findMany.mock.calls[0]?.[0]).toMatchObject({
      where: { tenantId: TENANT, name: { contains: 'analg', mode: 'insensitive' } },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
      skip: 10,
      take: 10,
    });
    expect(count).toHaveBeenCalledWith({
      where: expect.objectContaining({ tenantId: TENANT }),
    });
    expect(page.data[0]).toEqual(SUMMARY);
  });

  it('creates a category and audits it', async () => {
    const { service, create, recordInTransaction } = makeService();

    const result = await service.create(TENANT, { name: ' Analgesics ' }, ACTOR);

    expect(create).toHaveBeenCalledWith({
      data: { tenantId: TENANT, name: 'Analgesics', description: null },
      select: { id: true },
    });
    expect(recordInTransaction).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ action: 'catalog.category.created', entityId: CATEGORY }),
    );
    expect(result).toEqual(SUMMARY);
  });

  it('returns not-found when updating a category outside the tenant', async () => {
    const { service } = makeService({ existing: null });

    await expect(service.update(TENANT, CATEGORY, { name: 'New' }, ACTOR)).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });

  it('renames and audits the change', async () => {
    const { service, updateMany, recordInTransaction } = makeService();

    await service.update(TENANT, CATEGORY, { name: 'Pain relief' }, ACTOR);

    expect(updateMany).toHaveBeenCalledWith({
      where: { id: CATEGORY },
      data: { name: 'Pain relief' },
    });
    expect(recordInTransaction).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ action: 'catalog.category.updated' }),
    );
  });

  it('returns not-found when deleting a category outside the tenant', async () => {
    const { service } = makeService({ deletedCount: 0 });

    await expect(service.remove(TENANT, CATEGORY, ACTOR)).rejects.toBeInstanceOf(NotFoundError);
  });

  it('deletes and audits the category', async () => {
    const { service, deleteMany, recordInTransaction } = makeService();

    await service.remove(TENANT, CATEGORY, ACTOR);

    expect(deleteMany).toHaveBeenCalledWith({ where: { id: CATEGORY, tenantId: TENANT } });
    expect(recordInTransaction).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ action: 'catalog.category.deleted', entityId: CATEGORY }),
    );
  });
});
