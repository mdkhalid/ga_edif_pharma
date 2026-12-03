import { Inject, Injectable } from '@nestjs/common';

import type { Gstr1Report } from '@medichain/shared-types';

import { ExtendedPrismaClient, PRISMA_EXTENDED } from '../../../database/prisma.service';
import type { SummaryReportQuery } from '../api/dto/report.dto';
import { buildGstr1, gstr1ToCsv } from '../domain/gstr1';

/**
 * GSTR-1 (B2B section 4A) from the invoice register (Phase 3).
 *
 * ## Why it is derived, not stored
 *
 * Every figure comes from `invoice` and `invoice_line` — the same rows the tax
 * invoice itself was built from. A separate GSTR-1 table would be a second copy
 * of tax data that could drift from the register, and the exit criterion is
 * precisely that the two agree. Summing from the register makes agreement true
 * by construction, and the reconciliation block proves it row by row.
 *
 * ## What is excluded
 *
 * Cancelled invoices are excluded — a cancelled invoice is not a supply.
 */
@Injectable()
export class Gstr1Service {
  constructor(@Inject(PRISMA_EXTENDED) private readonly prisma: ExtendedPrismaClient) {}

  async build(tenantId: string, query: SummaryReportQuery): Promise<Gstr1Report> {
    const from = query.from === undefined ? null : new Date(query.from);
    const to = query.to === undefined ? null : new Date(query.to);
    const dateBounds = {
      ...(from !== null ? { gte: from } : {}),
      ...(to !== null ? { lte: to } : {}),
    };
    const where = {
      tenantId,
      status: 'ISSUED' as const,
      ...(Object.keys(dateBounds).length === 0 ? {} : { invoiceDate: dateBounds }),
    };

    // One query for the lines (the GSTR-1 side), one aggregate for the headers
    // (the register side). They read different columns on purpose.
    const [invoices, register] = await Promise.all([
      this.prisma.invoice.findMany({
        where,
        select: {
          invoiceNumber: true,
          invoiceDate: true,
          total: true,
          customerStateCode: true,
          organisation: { select: { legalName: true, gstin: true } },
          lines: {
            select: { taxRate: true, taxableValue: true, cgst: true, sgst: true, igst: true },
          },
        },
        orderBy: [{ invoiceDate: 'asc' }, { invoiceNumber: 'asc' }],
      }),
      this.prisma.invoice.aggregate({
        where,
        _count: { _all: true },
        _sum: { taxableAmount: true, totalTax: true, total: true },
      }),
    ]);

    return buildGstr1(
      { from: query.from ?? null, to: query.to ?? null },
      invoices,
      {
        invoiceCount: register._count._all,
        taxableAmount: register._sum.taxableAmount,
        totalTax: register._sum.totalTax,
        total: register._sum.total,
      },
    );
  }

  async csv(tenantId: string, query: SummaryReportQuery): Promise<string> {
    return gstr1ToCsv(await this.build(tenantId, query));
  }
}
