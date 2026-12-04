import { Controller, Get, Header, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProduces, ApiTags } from '@nestjs/swagger';

import {
  Capability,
  type Gstr1Report,
  type PaymentReconciliationReport,
  type ReportSummary,
} from '@medichain/shared-types';

import { CurrentTenant, RequireCapability } from '../../../common/decorators';
import { Gstr1Service } from '../application/gstr1.service';
import { PaymentReconciliationService } from '../application/payment-reconciliation.service';
import { summaryToCsv } from '../application/report-csv';
import { ReportQueryService } from '../application/report-query.service';
import { SummaryReportQuery } from './dto/report.dto';

/**
 * Read-only management summary (B2).
 *
 * `report:read` shows the aggregates; `report:export` downloads the same figures
 * as CSV. The split is deliberate: bulk disclosure has a different risk profile
 * from showing a dashboard, so the export needs its own capability.
 */
@ApiTags('reports')
@ApiBearerAuth()
@Controller('reports')
export class ReportsController {
  constructor(
    private readonly reports: ReportQueryService,
    private readonly gstr1: Gstr1Service,
    private readonly reconciliation: PaymentReconciliationService,
  ) {}

  @Get('summary')
  @RequireCapability(Capability.REPORT_READ)
  @ApiOperation({ summary: 'Summarise orders, payments, invoices and prescriptions' })
  async summary(
    @CurrentTenant() tenantId: string,
    @Query() query: SummaryReportQuery,
  ): Promise<{ data: ReportSummary }> {
    return { data: await this.reports.summary(tenantId, query) };
  }

  @Get('summary/export')
  @RequireCapability(Capability.REPORT_EXPORT)
  @ApiProduces('text/csv')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="report-summary.csv"')
  @ApiOperation({ summary: 'Download the same summary as CSV' })
  async exportCsv(
    @CurrentTenant() tenantId: string,
    @Query() query: SummaryReportQuery,
  ): Promise<string> {
    return summaryToCsv(await this.reports.summary(tenantId, query));
  }

  @Get('gstr1')
  @RequireCapability(Capability.REPORT_READ)
  @ApiOperation({
    summary: 'GSTR-1 B2B section 4A with a reconciliation against the invoice register',
  })
  async gstr1Report(
    @CurrentTenant() tenantId: string,
    @Query() query: SummaryReportQuery,
  ): Promise<{ data: Gstr1Report }> {
    return { data: await this.gstr1.build(tenantId, query) };
  }

  @Get('gstr1/export')
  @RequireCapability(Capability.REPORT_EXPORT)
  @ApiProduces('text/csv')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="gstr1-b2b.csv"')
  @ApiOperation({ summary: 'Download the GSTR-1 B2B section as CSV' })
  async gstr1Export(
    @CurrentTenant() tenantId: string,
    @Query() query: SummaryReportQuery,
  ): Promise<string> {
    return this.gstr1.csv(tenantId, query);
  }

  @Get('payment-reconciliation')
  @RequireCapability(Capability.REPORT_READ)
  @ApiOperation({
    summary: 'Reconcile captured payments against issued invoices by order',
    description:
      'Read-only: unexplained orders are reported to the paisa, never posted. ' +
      'A nightly run audits the same figures under an advisory lock.',
  })
  async reconciliationReport(
    @CurrentTenant() tenantId: string,
    @Query() query: SummaryReportQuery,
  ): Promise<{ data: PaymentReconciliationReport }> {
    return { data: await this.reconciliation.build(tenantId, query) };
  }

  @Get('payment-reconciliation/export')
  @RequireCapability(Capability.REPORT_EXPORT)
  @ApiProduces('text/csv')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="payment-reconciliation.csv"')
  @ApiOperation({ summary: 'Download the unexplained reconciliation rows as CSV' })
  async reconciliationExport(
    @CurrentTenant() tenantId: string,
    @Query() query: SummaryReportQuery,
  ): Promise<string> {
    return this.reconciliation.csv(tenantId, query);
  }
}
