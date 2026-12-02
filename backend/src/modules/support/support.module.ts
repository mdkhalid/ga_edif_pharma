import { Module } from '@nestjs/common';

import { SupportTicketsController } from './api/support-tickets.controller';
import { SupportTicketQueryService } from './application/support-ticket-query.service';

/**
 * Support module (B2).
 *
 * The directory did not exist until this slice. It now exposes a read-only view
 * of support tickets against the new `support_ticket` table; raising, assigning
 * and resolving are a separate, audited write slice and are not wired here.
 */
@Module({
  controllers: [SupportTicketsController],
  providers: [SupportTicketQueryService],
})
export class SupportModule {}
