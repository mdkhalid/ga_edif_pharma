import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { Capability, type ReportSummary } from '@medichain/shared-types';

import { CurrentTenant, RequireCapability } from '../../../common/decorators';
import { ReportQueryService } from '../application/report-query.service';
import { SummaryReportQuery } from './dto/report.dto';

/**
 * Read-only management summary (B2), behind `report:read`.
 *
 * There is no export route here: `report:export` is a separate capability and
 * exporting data has a different risk profile (bulk disclosure) from showing
 * aggregates. The controller exposes one bounded query and nothing that writes.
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
}
