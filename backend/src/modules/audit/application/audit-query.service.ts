import { Inject, Injectable } from '@nestjs/common';

import type { AuditLogPage, AuditLogSummary, JsonValue } from '@medichain/shared-types';

import { buildOffsetMeta, resolveOffset } from '../../../common/utils/pagination.util';
import { ExtendedPrismaClient, PRISMA_EXTENDED } from '../../../database/prisma.service';
import type { ListAuditLogQuery } from '../api/dto/audit.dto';

interface AuditRow {
  readonly id: string;
  readonly tenantId: string;
  readonly action: string;
  readonly entity: string | null;
  readonly entityId: string | null;
  readonly actorType: AuditLogSummary['actorType'];
  readonly actorId: string | null;
  readonly actorEmail: string | null;
  readonly actorRole: string | null;
  readonly outcome: AuditLogSummary['outcome'];
  readonly correlationId: string | null;
  readonly requestId: string | null;
  readonly ipAddress: string | null;
  readonly userAgent: string | null;
  readonly changes: JsonValue | null;
  readonly metadata: JsonValue | null;
  readonly createdAt: Date;
}

/**
 * Read model for the append-only audit trail (B2).
 *
 * Read-only by construction: this service has no write method, so the only way
 * to append an entry remains `AuditService`, and the database triggers still
 * refuse an update or delete. Exposing the trail to support staff does not make
 * it editable.
 *
 * The tenant is filtered twice on purpose. The Prisma extension injects the
 * tenant from the request context into every query on `AuditLog`; the explicit
 * `tenantId` here is a second check for the case where a caller runs briefly
 * without ambient context. It is defence in depth, not a replacement for the
 * extension.
 */
@Injectable()
export class AuditQueryService {
  constructor(@Inject(PRISMA_EXTENDED) private readonly prisma: ExtendedPrismaClient) {}

  async list(tenantId: string, query: ListAuditLogQuery): Promise<AuditLogPage> {
    const resolved = resolveOffset(query.page, query.pageSize);
    const action = query.action?.trim() ?? '';
    const entity = query.entity?.trim() ?? '';

    const where = {
      tenantId,
      ...(action !== '' ? { action: { contains: action, mode: 'insensitive' as const } } : {}),
      ...(entity !== '' ? { entity } : {}),
      ...(query.outcome !== undefined ? { outcome: query.outcome as never } : {}),
      ...(query.actorId !== undefined ? { actorId: query.actorId } : {}),
      ...(query.correlationId !== undefined ? { correlationId: query.correlationId } : {}),
    };

    const [rows, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where,
        // Newest first, with the id as a stable tie-breaker: two entries can
        // share a timestamp (the log is written inside a transaction), and an
        // unordered tie would repeat or skip rows between pages.
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: resolved.skip,
        take: resolved.take,
      }),
      this.prisma.auditLog.count({ where }),
    ]);

    return {
      data: (rows as unknown as readonly AuditRow[]).map(toSummary),
      meta: buildOffsetMeta(total, resolved),
    };
  }
}

function toSummary(row: AuditRow): AuditLogSummary {
  return {
    id: row.id,
    tenantId: row.tenantId,
    action: row.action,
    entity: row.entity,
    entityId: row.entityId,
    actorType: row.actorType,
    actorId: row.actorId,
    actorEmail: row.actorEmail,
    actorRole: row.actorRole,
    outcome: row.outcome,
    correlationId: row.correlationId,
    requestId: row.requestId,
    ipAddress: row.ipAddress,
    userAgent: row.userAgent,
    changes: row.changes,
    metadata: row.metadata,
    createdAt: row.createdAt.toISOString(),
  };
}
