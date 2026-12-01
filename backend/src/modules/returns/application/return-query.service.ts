import { Inject, Injectable } from '@nestjs/common';

import type { ReturnRequestPage, ReturnRequestSummary, ReturnStatus } from '@medichain/shared-types';

import { buildOffsetMeta, resolveOffset } from '../../../common/utils/pagination.util';
import { ExtendedPrismaClient, PRISMA_EXTENDED } from '../../../database/prisma.service';
import type { ListReturnsQuery } from '../api/dto/return.dto';

interface ReturnRow {
  readonly id: string;
  readonly tenantId: string;
  readonly organisationId: string;
  readonly orderId: string | null;
  readonly invoiceId: string | null;
  readonly reason: string;
  readonly status: ReturnStatus;
  readonly notes: string | null;
  readonly requestedAt: Date;
  readonly decidedAt: Date | null;
  readonly decidedBy: string | null;
  readonly decisionReason: string | null;
  readonly createdAt: Date;
}

/**
 * Read-only return-request viewer (B2).
 *
 * The tenant is filtered twice, as in the other readers. The `ReturnRequest`
 * model is tenant-scoped in the extension, and the explicit `tenantId` here is
 * defence in depth. There is no approve/receive/credit method: those change
 * stock and money, so they belong to an audited write slice.
 */
@Injectable()
export class ReturnQueryService {
  constructor(@Inject(PRISMA_EXTENDED) private readonly prisma: ExtendedPrismaClient) {}

  async list(tenantId: string, query: ListReturnsQuery): Promise<ReturnRequestPage> {
    const resolved = resolveOffset(query.page, query.pageSize);
    const reason = query.reason?.trim() ?? '';

    const where = {
      tenantId,
      ...(query.status !== undefined ? { status: query.status as never } : {}),
      ...(query.organisationId !== undefined ? { organisationId: query.organisationId } : {}),
      ...(reason !== '' ? { reason: { contains: reason, mode: 'insensitive' as const } } : {}),
    };

    const select = {
      id: true,
      tenantId: true,
      organisationId: true,
      orderId: true,
      invoiceId: true,
      reason: true,
      status: true,
      notes: true,
      requestedAt: true,
      decidedAt: true,
      decidedBy: true,
      decisionReason: true,
      createdAt: true,
    } as const;

    const [rows, total] = await Promise.all([
      this.prisma.returnRequest.findMany({
        where,
        select,
        orderBy: [{ requestedAt: 'desc' }, { id: 'desc' }],
        skip: resolved.skip,
        take: resolved.take,
      }),
      this.prisma.returnRequest.count({ where }),
    ]);

    return {
      data: (rows as unknown as readonly ReturnRow[]).map(toSummary),
      meta: buildOffsetMeta(total, resolved),
    };
  }
}

function toSummary(row: ReturnRow): ReturnRequestSummary {
  return {
    id: row.id,
    tenantId: row.tenantId,
    organisationId: row.organisationId,
    orderId: row.orderId,
    invoiceId: row.invoiceId,
    reason: row.reason,
    status: row.status,
    notes: row.notes,
    requestedAt: row.requestedAt.toISOString(),
    decidedAt: row.decidedAt === null ? null : row.decidedAt.toISOString(),
    decidedBy: row.decidedBy,
    decisionReason: row.decisionReason,
    createdAt: row.createdAt.toISOString(),
  };
}
