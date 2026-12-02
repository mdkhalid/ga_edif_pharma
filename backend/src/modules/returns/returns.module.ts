import { Module } from '@nestjs/common';

import { ReturnsController } from './api/returns.controller';
import { ReturnAdminService } from './application/return-admin.service';
import { ReturnQueryService } from './application/return-query.service';

/**
 * Returns module (B2).
 *
 * The viewer is joined by approve/reject decisions. Receiving the goods and
 * crediting the buyer remain a separate slice: they need a line-level return
 * model before stock and money can move safely.
 */
@Module({
  controllers: [ReturnsController],
  providers: [ReturnQueryService, ReturnAdminService],
})
export class ReturnsModule {}
