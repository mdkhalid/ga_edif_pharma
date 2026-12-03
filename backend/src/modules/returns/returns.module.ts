import { Module } from '@nestjs/common';

import { ReturnsController } from './api/returns.controller';
import { ReturnAdminService } from './application/return-admin.service';
import { ReturnQueryService } from './application/return-query.service';
import { ReturnWriteService } from './application/return-write.service';

/**
 * Returns module (B2).
 *
 * The viewer and the decision slice are joined by the receipt and credit slice:
 * a buyer raises lines against a delivered order, an approver decides, a
 * warehouse operator receives the goods into stock, and finance issues the GST
 * credit note. Every transition is row-locked and audited.
 */
@Module({
  controllers: [ReturnsController],
  providers: [ReturnQueryService, ReturnWriteService, ReturnAdminService],
})
export class ReturnsModule {}
