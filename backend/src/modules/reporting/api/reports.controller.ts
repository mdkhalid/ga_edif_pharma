import { Controller, Get, Header, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProduces, ApiTags } from '@nestjs/swagger';

import { Capability, type ReportSummary } from '@medichain/shared-types';

import { CurrentTenant, RequireCapability } from '../../../common/decorators';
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
  constructor(private readonly reports: ReportQueryService) {}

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
}
