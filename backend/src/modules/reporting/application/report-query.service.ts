import { Inject, Injectable } from '@nestjs/common';

import {
  PaymentStatus,
  type DecimalString,
  type ReportSummary,
} from '@medichain/shared-types';

import { ExtendedPrismaClient, PRISMA_READ } from '../../../database/prisma.service';
import type { SummaryReportQuery } from '../api/dto/report.dto';

/** Prisma returns `Decimal` objects; their own `toString` is the exact value. */
function decimalString(value: { toString(): string } | null): DecimalString {
  return value === null ? '0' : value.toString();
}

interface StatusCount {
  readonly status: string;
  readonly _count: { readonly _all: number };
}

/**
 * Read-only back-office summary (B2).
 *
 * All figures come from persisted rows through the tenant-scoped read client
 * (`PRISMA_READ` resolves to the replica when configured, else the primary);
 * the explicit `tenantId` in each `where` is defence in depth, matching the
 * users, roles and audit readers. There is no export or write route — exporting
 * a spreadsheet is a separate capability (`report:export`) and a separate
 * slice. Aggregates are done in the database, not by loading rows into Node,
 * so the cost does not grow with the tenant's order history.
 */
@Injectable()
export class ReportQueryService {
  constructor(@Inject(PRISMA_READ) private readonly prisma: ExtendedPrismaClient) {}

  async summary(tenantId: string, query: SummaryReportQuery): Promise<ReportSummary> {
    const from = query.from === undefined ? null : new Date(query.from);
    const to = query.to === undefined ? null : new Date(query.to);

    // `createdAt` is the business event time for orders, payments and
    // prescriptions. Invoices carry their own `invoiceDate`, which is the date
    // on the tax invoice and the one a finance user expects to filter by.
    // Build the bounds as one object: two separate spreads keyed `createdAt`
    // would replace each other and silently drop the lower bound.
    const createdBounds = {
      ...(from !== null ? { gte: from } : {}),
      ...(to !== null ? { lte: to } : {}),
    };
    const invoiceBounds = {
      ...(from !== null ? { gte: from } : {}),
      ...(to !== null ? { lte: to } : {}),
    };
    const createdRange = {
      tenantId,
      ...(Object.keys(createdBounds).length === 0 ? {} : { createdAt: createdBounds }),
    };
    const invoiceRange = {
      tenantId,
      ...(Object.keys(invoiceBounds).length === 0 ? {} : { invoiceDate: invoiceBounds }),
    };

    const [byStatus, orders, captured, refunded, invoices, pendingPrescriptions] =
      await Promise.all([
        this.prisma.customerOrder.groupBy({
          by: ['status'],
          where: createdRange,
          _count: { _all: true },
        }),
        this.prisma.customerOrder.aggregate({
          where: createdRange,
          _count: { _all: true },
          _sum: { total: true },
        }),
        this.prisma.payment.aggregate({
          where: { ...createdRange, status: PaymentStatus.CAPTURED },
          _count: { _all: true },
          _sum: { amount: true },
        }),
        this.prisma.payment.aggregate({
          where: { ...createdRange, status: PaymentStatus.REFUNDED },
          _sum: { amount: true },
        }),
        this.prisma.invoice.aggregate({
          where: { ...invoiceRange, status: 'ISSUED' },
          _count: { _all: true },
          _sum: { total: true },
        }),
        this.prisma.prescription.count({
          where: { ...createdRange, status: 'PENDING_VERIFICATION' },
        }),
      ]);

    const statusCounts: Record<string, number> = {};
    for (const row of byStatus as unknown as readonly StatusCount[]) {
      statusCounts[row.status] = row._count._all;
    }

    return {
      period: {
        from: query.from ?? null,
        to: query.to ?? null,
      },
      orders: {
        total: orders._count._all,
        byStatus: statusCounts,
        totalValue: decimalString(orders._sum.total),
      },
      payments: {
        capturedCount: captured._count._all,
        capturedTotal: decimalString(captured._sum.amount),
        refundedTotal: decimalString(refunded._sum.amount),
      },
      invoices: {
        issuedCount: invoices._count._all,
        issuedTotal: decimalString(invoices._sum.total),
      },
      prescriptions: { pendingCount: pendingPrescriptions },
    };
  }
}
