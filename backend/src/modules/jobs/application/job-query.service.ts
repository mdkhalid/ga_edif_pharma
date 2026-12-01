import { Inject, Injectable } from '@nestjs/common';

import type { JobPage, JobSummary, OutboxStatus } from '@medichain/shared-types';

import { buildOffsetMeta, resolveOffset } from '../../../common/utils/pagination.util';
import { ExtendedPrismaClient, PRISMA_EXTENDED } from '../../../database/prisma.service';
import type { ListJobsQuery } from '../api/dto/job.dto';

interface JobRow {
  readonly id: string;
  readonly tenantId: string | null;
  readonly eventType: string;
  readonly aggregateType: string;
  readonly aggregateId: string;
  readonly status: OutboxStatus;
  readonly attempts: number;
  readonly maxAttempts: number;
  readonly lastError: string | null;
  readonly publishedAt: Date | null;
  readonly availableAt: Date;
  readonly createdAt: Date;
}

/**
 * Read-only view of the transactional outbox (B2).
 *
 * `OutboxEvent` is tenant-optional: a few platform events have no tenant. The
 * extension injects the tenant filter when a tenant is present; the explicit
 * `tenantId` here is what stops a request with a missing ambient context from
 * reading every tenant's queue.
 *
 * The `payload` column is never selected. It can hold order and organisation
 * data, and this viewer answers only "what is queued, what failed and why".
 * There is no retry or purge method: both change delivery, so they belong to a
 * separate, audited write slice.
 */
@Injectable()
export class JobQueryService {
  constructor(@Inject(PRISMA_EXTENDED) private readonly prisma: ExtendedPrismaClient) {}

  async list(tenantId: string, query: ListJobsQuery): Promise<JobPage> {
    const resolved = resolveOffset(query.page, query.pageSize);
    const eventType = query.eventType?.trim() ?? '';
    const aggregateType = query.aggregateType?.trim() ?? '';

    const where = {
      tenantId,
      ...(query.status !== undefined ? { status: query.status as never } : {}),
      ...(eventType !== ''
        ? { eventType: { contains: eventType, mode: 'insensitive' as const } }
        : {}),
      ...(aggregateType !== '' ? { aggregateType } : {}),
    };

    const select = {
      id: true,
      tenantId: true,
      eventType: true,
      aggregateType: true,
      aggregateId: true,
      status: true,
      attempts: true,
      maxAttempts: true,
      lastError: true,
      publishedAt: true,
      availableAt: true,
      createdAt: true,
    } as const;

    const [rows, total] = await Promise.all([
      this.prisma.outboxEvent.findMany({
        where,
        select,
        // Newest first with an id tie-breaker; jobs created in one transaction
        // can share a timestamp, and an unordered tie repeats rows across pages.
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: resolved.skip,
        take: resolved.take,
      }),
      this.prisma.outboxEvent.count({ where }),
    ]);

    return {
      data: (rows as unknown as readonly JobRow[]).map(toSummary),
      meta: buildOffsetMeta(total, resolved),
    };
  }
}

function toSummary(row: JobRow): JobSummary {
  return {
    id: row.id,
    tenantId: row.tenantId,
    eventType: row.eventType,
    aggregateType: row.aggregateType,
    aggregateId: row.aggregateId,
    status: row.status,
    attempts: row.attempts,
    maxAttempts: row.maxAttempts,
    lastError: row.lastError,
    publishedAt: row.publishedAt === null ? null : row.publishedAt.toISOString(),
    availableAt: row.availableAt.toISOString(),
    createdAt: row.createdAt.toISOString(),
  };
}
