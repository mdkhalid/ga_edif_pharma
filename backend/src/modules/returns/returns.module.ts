import { Module } from '@nestjs/common';

import { ReturnsController } from './api/returns.controller';
import { ReturnQueryService } from './application/return-query.service';

/**
 * Returns module (B2).
 *
 * The directory was an empty placeholder until this slice. It now exposes a
 * read-only view of return requests against the new `return_request` table; the
 * approve/receive/credit writes that change stock and money are a separate,
 * audited slice and are not wired here.
 */
@Module({
  controllers: [ReturnsController],
  providers: [ReturnQueryService],
})
export class ReturnsModule {}
