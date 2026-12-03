import { Module } from '@nestjs/common';

import { ReportsController } from './api/reports.controller';
import { Gstr1Service } from './application/gstr1.service';
import { ReportQueryService } from './application/report-query.service';

/**
 * Reporting module (B2).
 *
 * The directory held only `.gitkeep` until this slice: there was no read API,
 * so there was nothing for a reports screen to call. The summary aggregates
 * existing tenant-scoped tables rather than introducing a reporting schema —
 * a denormalised projection would need a refresh strategy before it could be
 * trusted, and a read-only aggregate is enough for a first viewer.
 *
 * The query service stays private: reporting is reached over HTTP, and no
 * other module needs to import it.
 */
@Module({
  controllers: [ReportsController],
  providers: [ReportQueryService, Gstr1Service],
})
export class ReportingModule {}
