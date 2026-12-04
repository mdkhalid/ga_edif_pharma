import { Inject, Injectable } from '@nestjs/common';

import type {
  CreditNoteSummary,
  ReturnRequestDetail,
  ReturnRequestLineSummary,
  ReturnRequestPage,
  ReturnRequestSummary,
  ReturnStatus,
} from '@medichain/shared-types';

import { NotFoundError } from '../../../common/exceptions/domain.exception';
import { buildOffsetMeta, resolveOffset } from '../../../common/utils/pagination.util';
import { ExtendedPrismaClient, PRISMA_EXTENDED } from '../../../database/prisma.service';
import { paisa } from '../../pricing';
import type { ListReturnsQuery } from '../api/dto/return.dto';

/**
 * Narrows every read to one organisation.
 *
 * Staff read the whole tenant; a buyer is limited to their own organisation. The
 * caller decides which, and a supplied scope always wins over the query filter —
 * a buyer cannot widen their view by sending someone else's id.
 */
export interface ReturnReadScope {
  readonly organisationId: string;
}

/** Shared by the list, the post-write read and the detail so they cannot drift. */
const RETURN_SUMMARY_SELECT = {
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

const RETURN_DETAIL_SELECT = {
  ...RETURN_SUMMARY_SELECT,
  receivedAt: true,
  receivedBy: true,
  receivedWarehouseId: true,
  creditedAt: true,
  creditedBy: true,
  lines: {
    select: {
      id: true,
      lineNo: true,
      productId: true,
      quantity: true,
      receiveQuantity: true,
      unitPrice: true,
      taxableValue: true,
      taxRate: true,
      hsnCode: true,
      description: true,
      product: { select: { name: true } },
    },
    orderBy: { lineNo: 'asc' as const },
  },
  creditNote: {
    select: {
      id: true,
      creditNoteNumber: true,
      status: true,
      noteDate: true,
      taxableAmount: true,
      totalTax: true,
      total: true,
      currency: true,
    },
  },
} as const;

interface DecimalLike {
  toString(): string;
}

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

interface ReturnLineRow {
  readonly id: string;
  readonly lineNo: number;
  readonly productId: string;
  readonly quantity: DecimalLike;
  readonly receiveQuantity: DecimalLike;
  readonly unitPrice: DecimalLike;
  readonly taxableValue: DecimalLike;
  readonly taxRate: DecimalLike;
  readonly hsnCode: string;
  readonly description: string | null;
  readonly product: { readonly name: string };
}

interface CreditNoteRow {
  readonly id: string;
  readonly creditNoteNumber: string;
  readonly status: string;
  readonly noteDate: Date;
  readonly taxableAmount: DecimalLike;
  readonly totalTax: DecimalLike;
  readonly total: DecimalLike;
  readonly currency: string;
}

interface ReturnDetailRow extends ReturnRow {
  readonly receivedAt: Date | null;
  readonly receivedBy: string | null;
  readonly receivedWarehouseId: string | null;
  readonly creditedAt: Date | null;
  readonly creditedBy: string | null;
  readonly lines: readonly ReturnLineRow[];
  readonly creditNote: CreditNoteRow | null;
}

/**
 * Return-request reads (B2).
 *
 * The tenant is filtered twice, as in the other readers. The `ReturnRequest`
 * model is tenant-scoped in the extension, and the explicit `tenantId` here is
 * defence in depth. The detail adds the lines and credit note; the writes that
 * change stock and money live in `ReturnAdminService` and `ReturnWriteService`.
 */
@Injectable()
export class ReturnQueryService {
  constructor(@Inject(PRISMA_EXTENDED) private readonly prisma: ExtendedPrismaClient) {}

  async list(
    tenantId: string,
    query: ListReturnsQuery,
    scope?: ReturnReadScope,
  ): Promise<ReturnRequestPage> {
    const resolved = resolveOffset(query.page, query.pageSize);
    const reason = query.reason?.trim() ?? '';
    const organisationId = scope?.organisationId ?? query.organisationId;

    const where = {
      tenantId,
      ...(query.status !== undefined ? { status: query.status as never } : {}),
      ...(organisationId !== undefined ? { organisationId } : {}),
      ...(reason !== '' ? { reason: { contains: reason, mode: 'insensitive' as const } } : {}),
    };

    const [rows, total] = await Promise.all([
      this.prisma.returnRequest.findMany({
        where,
        select: RETURN_SUMMARY_SELECT,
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

  /** Reads one return request after a write, using the same projection. */
  async getById(
    tenantId: string,
    id: string,
    scope?: ReturnReadScope,
  ): Promise<ReturnRequestSummary> {
    const row = await this.prisma.returnRequest.findFirst({
      where: { id, tenantId, ...(scope === undefined ? {} : { organisationId: scope.organisationId }) },
      select: RETURN_SUMMARY_SELECT,
    });

    if (row === null) throw new NotFoundError('Return request not found.');
    return toSummary(row as unknown as ReturnRow);
  }

  /** One return request with its lines and, once issued, its credit note. */
  async getDetail(
    tenantId: string,
    id: string,
    scope?: ReturnReadScope,
  ): Promise<ReturnRequestDetail> {
    const row = await this.prisma.returnRequest.findFirst({
      where: { id, tenantId, ...(scope === undefined ? {} : { organisationId: scope.organisationId }) },
      select: RETURN_DETAIL_SELECT,
    });

    if (row === null) throw new NotFoundError('Return request not found.');
    return toDetail(row as unknown as ReturnDetailRow);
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

function toLine(row: ReturnLineRow): ReturnRequestLineSummary {
  return {
    id: row.id,
    lineNo: row.lineNo,
    productId: row.productId,
    productName: row.product.name,
    quantity: row.quantity.toString(),
    receiveQuantity: row.receiveQuantity?.toString() ?? row.quantity.toString(),
    unitPrice: paisa(row.unitPrice.toString()),
    taxableValue: paisa(row.taxableValue.toString()),
    taxRate: row.taxRate.toString(),
    hsnCode: row.hsnCode,
    description: row.description,
  };
}

function toCreditNote(row: CreditNoteRow): CreditNoteSummary {
  return {
    id: row.id,
    creditNoteNumber: row.creditNoteNumber,
    status: row.status,
    noteDate: row.noteDate.toISOString(),
    taxableAmount: paisa(row.taxableAmount.toString()),
    totalTax: paisa(row.totalTax.toString()),
    total: paisa(row.total.toString()),
    currency: row.currency,
  };
}

function toDetail(row: ReturnDetailRow): ReturnRequestDetail {
  return {
    ...toSummary(row),
    receivedAt: row.receivedAt === null ? null : row.receivedAt.toISOString(),
    receivedBy: row.receivedBy,
    receivedWarehouseId: row.receivedWarehouseId,
    creditedAt: row.creditedAt === null ? null : row.creditedAt.toISOString(),
    creditedBy: row.creditedBy,
    lines: row.lines.map(toLine),
    creditNote: row.creditNote === null ? null : toCreditNote(row.creditNote),
  };
}
