import { Inject, Injectable } from '@nestjs/common';

import type {
  SupportTicketCategory,
  SupportTicketPage,
  SupportTicketPriority,
  SupportTicketStatus,
  SupportTicketSummary,
} from '@medichain/shared-types';

import { buildOffsetMeta, resolveOffset } from '../../../common/utils/pagination.util';
import { ExtendedPrismaClient, PRISMA_EXTENDED } from '../../../database/prisma.service';
import type { ListSupportTicketsQuery } from '../api/dto/support-ticket.dto';

interface SupportTicketRow {
  readonly id: string;
  readonly tenantId: string;
  readonly organisationId: string;
  readonly orderId: string | null;
  readonly ticketNo: string;
  readonly subject: string;
  readonly category: SupportTicketCategory;
  readonly priority: SupportTicketPriority;
  readonly status: SupportTicketStatus;
  readonly assigneeId: string | null;
  readonly raisedBy: string | null;
  readonly description: string | null;
  readonly resolvedAt: Date | null;
  readonly closedAt: Date | null;
  readonly createdAt: Date;
}

/**
 * Read-only support-ticket viewer (B2).
 *
 * The tenant is filtered twice, as in the other readers. The `SupportTicket`
 * model is tenant-scoped in the extension, and the explicit `tenantId` here is
 * defence in depth. There is no raise/assign/resolve method: those notify a
 * counterparty and are audited, so they belong to a separate write slice.
 */
@Injectable()
export class SupportTicketQueryService {
  constructor(@Inject(PRISMA_EXTENDED) private readonly prisma: ExtendedPrismaClient) {}

  async list(tenantId: string, query: ListSupportTicketsQuery): Promise<SupportTicketPage> {
    const resolved = resolveOffset(query.page, query.pageSize);
    const subject = query.subject?.trim() ?? '';

    const where = {
      tenantId,
      ...(query.status !== undefined ? { status: query.status as never } : {}),
      ...(query.priority !== undefined ? { priority: query.priority as never } : {}),
      ...(query.category !== undefined ? { category: query.category as never } : {}),
      ...(query.organisationId !== undefined ? { organisationId: query.organisationId } : {}),
      ...(query.orderId !== undefined ? { orderId: query.orderId } : {}),
      ...(query.assigneeId !== undefined ? { assigneeId: query.assigneeId } : {}),
      ...(subject !== '' ? { subject: { contains: subject, mode: 'insensitive' as const } } : {}),
    };

    const select = {
      id: true,
      tenantId: true,
      organisationId: true,
      orderId: true,
      ticketNo: true,
      subject: true,
      category: true,
      priority: true,
      status: true,
      assigneeId: true,
      raisedBy: true,
      description: true,
      resolvedAt: true,
      closedAt: true,
      createdAt: true,
    } as const;

    const [rows, total] = await Promise.all([
      this.prisma.supportTicket.findMany({
        where,
        select,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: resolved.skip,
        take: resolved.take,
      }),
      this.prisma.supportTicket.count({ where }),
    ]);

    return {
      data: (rows as unknown as readonly SupportTicketRow[]).map(toSummary),
      meta: buildOffsetMeta(total, resolved),
    };
  }
}

function toSummary(row: SupportTicketRow): SupportTicketSummary {
  return {
    id: row.id,
    tenantId: row.tenantId,
    organisationId: row.organisationId,
    orderId: row.orderId,
    ticketNo: row.ticketNo,
    subject: row.subject,
    category: row.category,
    priority: row.priority,
    status: row.status,
    assigneeId: row.assigneeId,
    raisedBy: row.raisedBy,
    description: row.description,
    resolvedAt: row.resolvedAt === null ? null : row.resolvedAt.toISOString(),
    closedAt: row.closedAt === null ? null : row.closedAt.toISOString(),
    createdAt: row.createdAt.toISOString(),
  };
}
