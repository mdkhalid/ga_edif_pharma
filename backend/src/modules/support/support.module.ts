import { Module } from '@nestjs/common';

import { SupportTicketsController } from './api/support-tickets.controller';
import { SupportTicketAdminService } from './application/support-ticket-admin.service';
import { SupportTicketQueryService } from './application/support-ticket-query.service';

/**
 * Support module (B2).
 *
 * The viewer is joined by assignment and status writes. Raising a ticket from
 * the buyer side and replying in a thread remain a separate surface.
 */
@Module({
  controllers: [SupportTicketsController],
  providers: [SupportTicketQueryService, SupportTicketAdminService],
})
export class SupportModule {}
