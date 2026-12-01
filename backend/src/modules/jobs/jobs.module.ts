import { Module } from '@nestjs/common';

import { JobsController } from './api/jobs.controller';
import { JobQueryService } from './application/job-query.service';

/**
 * Jobs module (B2).
 *
 * The directory was an empty placeholder until this slice. It now exposes a
 * read-only view of the existing outbox, not a new queue: the P10 relay already
 * owns claim, retry and dead-letter semantics, and duplicating them here would
 * create two authorities for the same rows.
 */
@Module({
  controllers: [JobsController],
  providers: [JobQueryService],
})
export class JobsModule {}
