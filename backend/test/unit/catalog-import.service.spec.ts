import { CatalogService } from '../../src/modules/catalog/application/catalog.service';

const TENANT = '11111111-1111-1111-1111-111111111111';
const ACTOR = '22222222-2222-2222-2222-222222222222';

function makeService() {
  const createMany = jest.fn(async (_args: { data: unknown[] }) => ({ count: 2 }));
  const tx = { product: { createMany } };
  const transaction = jest.fn(async (fn: (client: unknown) => Promise<unknown>) => fn(tx));
  const recordInTransaction = jest.fn(async () => undefined);

  const uow = { transaction } as unknown as ConstructorParameters<typeof CatalogService>[1];
  const audit = { recordInTransaction } as unknown as ConstructorParameters<typeof CatalogService>[2];
  const prisma = {} as unknown as ConstructorParameters<typeof CatalogService>[0];

  return {
    service: new CatalogService(prisma, uow, audit),
    transaction,
    createMany,
    recordInTransaction,
  };
}

const VALID_CSV = [
  'name,schedule,price',
  'Dolo 650,OTC,30',
  'Azithral 500,H,120.50',
].join('\n');

describe('CatalogService.importProducts', () => {
  it('validates without writing on a dry run', async () => {
    const { service, transaction, createMany } = makeService();

    const result = await service.importProducts(TENANT, { csv: VALID_CSV, dryRun: true }, ACTOR);

    expect(transaction).not.toHaveBeenCalled();
    expect(createMany).not.toHaveBeenCalled();
    expect(result).toMatchObject({ dryRun: true, totalRows: 2, validRows: 2, created: 0, errors: [] });
  });

  it('writes nothing when any row is invalid', async () => {
    const { service, transaction } = makeService();

    const result = await service.importProducts(
      TENANT,
      { csv: ['name,schedule,price', 'Dolo,ZZ,30'].join('\n') },
      ACTOR,
    );

    expect(transaction).not.toHaveBeenCalled();
    expect(result.created).toBe(0);
    expect(result.errors).toHaveLength(1);
  });

  it('creates every valid row in one transaction and audits the count', async () => {
    const { service, createMany, recordInTransaction } = makeService();

    const result = await service.importProducts(TENANT, { csv: VALID_CSV }, ACTOR);

    expect(createMany).toHaveBeenCalledTimes(1);
    const data = createMany.mock.calls[0]?.[0]?.data as Array<Record<string, unknown>>;
    expect(data).toHaveLength(2);
    expect(data[0]).toMatchObject({ tenantId: TENANT, name: 'Dolo 650', schedule: 'OTC' });
    expect(data[1]).toMatchObject({ tenantId: TENANT, name: 'Azithral 500', schedule: 'H' });
    expect(recordInTransaction).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        action: 'catalog.product.imported',
        entity: 'Product',
        metadata: { count: 2 },
      }),
    );
    expect(result).toMatchObject({ dryRun: false, totalRows: 2, validRows: 2, created: 2, errors: [] });
  });

  it('reports a header-only file instead of writing an empty import', async () => {
    const { service, transaction } = makeService();

    const result = await service.importProducts(
      TENANT,
      { csv: 'name,schedule,price' },
      ACTOR,
    );

    expect(transaction).not.toHaveBeenCalled();
    expect(result.created).toBe(0);
    expect(result.errors[0]).toMatchObject({ row: 0, field: 'csv' });
  });
});
