import { Global, Module } from '@nestjs/common';

import { AuditController } from './api/audit.controller';
import { AuditQueryService } from './application/audit-query.service';
import { AuditService } from './application/audit.service';

/**
 * Audit module.
 *
 * `@Global()` because auditing is a cross-cutting obligation, not an optional
 * feature: any module that mutates state may need to record why. Requiring an
 * explicit import would mean the module that forgot it silently produces no
 * audit trail — and a gap in an audit trail is only discovered during an
 * investigation, which is the worst possible time.
 *
 * The module also owns the read-only viewer (B2). `AuditQueryService` is kept
 * private: no other module needs to read the trail, and keeping the reader
 * behind this controller makes the read surface auditable in one place.
 */
@Global()
@Module({
  controllers: [AuditController],
  providers: [AuditService, AuditQueryService],
  exports: [AuditService],
})
export class AuditModule {}
