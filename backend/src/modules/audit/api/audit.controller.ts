import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { Capability, type AuditLogPage } from '@medichain/shared-types';

import { CurrentTenant, RequireCapability } from '../../../common/decorators';
import { AuditQueryService } from '../application/audit-query.service';
import { ListAuditLogQuery } from './dto/audit.dto';

/**
 * Read-only audit trail endpoint (B2).
 *
 * There is intentionally no write route. Entries are recorded by `AuditService`
 * from the code paths that change state; the database's triggers make the table
 * append-only, and this controller makes the API surface match that promise.
 */
@ApiTags('audit')
@ApiBearerAuth()
@Controller('audit/logs')
export class AuditController {
  constructor(private readonly audit: AuditQueryService) {}

  @Get()
  @RequireCapability(Capability.AUDIT_READ)
  @ApiOperation({ summary: 'List audit log entries for the current tenant' })
  async list(
    @CurrentTenant() tenantId: string,
    @Query() query: ListAuditLogQuery,
  ): Promise<AuditLogPage> {
    return this.audit.list(tenantId, query);
  }
}
