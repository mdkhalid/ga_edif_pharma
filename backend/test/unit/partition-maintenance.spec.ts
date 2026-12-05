import { AppConfigService } from '../../src/config/app-config.service';
import { PartitionMaintenanceService } from '../../src/database/partition-maintenance.service';
import type { ExtendedPrismaClient } from '../../src/database/prisma.service';

function makeService() {
  const queryRaw = jest.fn(async () => [{ name: 'created' }]);
  const executeRawUnsafe = jest.fn(async () => 1);
  const tx = { $queryRaw: queryRaw, $executeRawUnsafe: executeRawUnsafe };
  const prisma = {
    $transaction: jest.fn(async (fn: (client: unknown) => Promise<unknown>) => fn(tx)),
  } as unknown as ExtendedPrismaClient;
  const config = { isSchedulerRole: true } as unknown as AppConfigService;
  return { service: new PartitionMaintenanceService(prisma, config), queryRaw, executeRawUnsafe };
}

describe('PartitionMaintenanceService', () => {
  it('ensures both tables for the current month and the requested months ahead', async () => {
    const { service, queryRaw, executeRawUnsafe } = makeService();

    const created = await service.ensurePartitions(1);

    expect(created).toEqual(['created', 'created', 'created', 'created']);
    expect(queryRaw).toHaveBeenCalledTimes(4);
    expect(executeRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining('pg_advisory_xact_lock'),
    );
  });

  it('stays idle in the test environment', () => {
    const { service } = makeService();
    service.onModuleInit();
    service.onModuleDestroy();
    expect((service as unknown as { timer: unknown }).timer).toBeNull();
  });
});
