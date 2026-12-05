import { Inject, Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';

import { requestContext } from '../common/context/request-context';
import { AppConfigService } from '../config/app-config.service';
import { type ExtendedPrismaClient, PRISMA_EXTENDED } from './prisma.service';

const PARTITIONED_TABLES = ['stock_ledger_entry', 'audit_log'] as const;
const ADVISORY_LOCK_KEY = "hashtext('medichain:partition-maintenance')::bigint";

/**
 * Keeps the monthly partitions ahead of writes.
 *
 * The migrations create a six-month window around deploy time. Without this, a
 * long-lived deployment eventually writes only to the DEFAULT partition, which
 * defeats partition pruning. Creating a partition after rows have landed in
 * DEFAULT fails, so this runs hourly in the `scheduler` role and creates the
 * current month plus the next three — well before each month begins.
 *
 * An advisory lock serialises concurrent pods; `CREATE TABLE IF NOT EXISTS`
 * alone is not enough, because two simultaneous creates can still race on the
 * catalogue. The whole pass is unscoped on purpose: there is no tenant behind a
 * schema-maintenance command and no HTTP principal to derive one from.
 */
@Injectable()
export class PartitionMaintenanceService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PartitionMaintenanceService.name);
  private timer: NodeJS.Timeout | null = null;

  constructor(
    @Inject(PRISMA_EXTENDED) private readonly prisma: ExtendedPrismaClient,
    private readonly config: AppConfigService,
  ) {}

  onModuleInit(): void {
    if (process.env.NODE_ENV === 'test' || !this.config.isSchedulerRole) return;

    void this.ensurePartitions().catch((error: unknown) => this.logFailure(error));
    const intervalMs = Number(process.env['PARTITION_MAINTENANCE_INTERVAL_MS'] ?? 3_600_000);
    this.timer = setInterval(() => {
      void this.ensurePartitions().catch((error: unknown) => this.logFailure(error));
    }, intervalMs);
  }

  onModuleDestroy(): void {
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
  }

  /** Creates the current month plus `aheadMonths` for both partitioned tables. */
  async ensurePartitions(aheadMonths = 3): Promise<string[]> {
    return requestContext.runUnscoped(async () => {
      const created: string[] = [];
      await this.prisma.$transaction(async (tx) => {
        await tx.$executeRawUnsafe(`SELECT pg_advisory_xact_lock(${ADVISORY_LOCK_KEY})`);

        const now = new Date();
        for (let offset = 0; offset <= aheadMonths; offset += 1) {
          const month = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offset, 1));
          const firstOfMonth = month.toISOString().slice(0, 10);
          for (const table of PARTITIONED_TABLES) {
            const rows = await tx.$queryRaw<Array<{ name: string }>>`
              SELECT medichain_ensure_monthly_partition(${table}, ${firstOfMonth}::date) AS name
            `;
            if (rows[0]?.name !== undefined) created.push(rows[0].name);
          }
        }
      });
      if (created.length > 0) this.logger.log(`Ensured partitions: ${created.join(', ')}`);
      return created;
    }, 'partition-maintenance');
  }

  private logFailure(error: unknown): void {
    this.logger.error(
      `Partition maintenance failed: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}
