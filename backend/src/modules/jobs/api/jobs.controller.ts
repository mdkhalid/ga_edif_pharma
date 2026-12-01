import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { Capability, type JobPage } from '@medichain/shared-types';

import { CurrentTenant, RequireCapability } from '../../../common/decorators';
import { JobQueryService } from '../application/job-query.service';
import { ListJobsQuery } from './dto/job.dto';

/**
 * Read-only outbox/job viewer (B2), behind `job:manage`.
 *
 * The name of the capability is about who may operate the queue; this route is
 * only the read half. Retrying a dead job is an audited mutation and is not
 * exposed here.
 */
@ApiTags('jobs')
@ApiBearerAuth()
@Controller('jobs')
export class JobsController {
  constructor(private readonly jobs: JobQueryService) {}

  @Get()
  @RequireCapability(Capability.JOB_MANAGE)
  @ApiOperation({ summary: 'List outbox jobs for the current tenant' })
  async list(
    @CurrentTenant() tenantId: string,
    @Query() query: ListJobsQuery,
  ): Promise<JobPage> {
    return this.jobs.list(tenantId, query);
  }
}
