import { Module } from '@nestjs/common';

import { SupportTicketsController } from './api/support-tickets.controller';
import { SupportConversationService } from './application/support-conversation.service';
import { SupportTicketAdminService } from './application/support-ticket-admin.service';
import { SupportTicketQueryService } from './application/support-ticket-query.service';

/**
 * Support module (B2).
 *
 * The viewer, staff assignment/status and the buyer conversation (raise, read,
 * reply) live here. Notifications to the counterparty remain a separate concern.
 */
@Module({
  controllers: [SupportTicketsController],
  providers: [SupportTicketQueryService, SupportTicketAdminService, SupportConversationService],
})
export class SupportModule {}
