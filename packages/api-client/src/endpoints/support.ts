import type {
  SupportTicketCategory,
  SupportTicketPage,
  SupportTicketPriority,
  SupportTicketStatus,
} from '@medichain/shared-types';

import { unwrapPage, type MediChainClient } from '../client';

/**
 * Read-only support-ticket client (B2).
 *
 * There is no raise, assign or resolve method: those notify a counterparty and
 * are audited writes. Keeping the client narrow makes that boundary visible to
 * every consumer.
 */
export interface ListSupportTicketsOptions {
  readonly status?: SupportTicketStatus;
  readonly priority?: SupportTicketPriority;
  readonly category?: SupportTicketCategory;
  readonly organisationId?: string;
  readonly orderId?: string;
  readonly assigneeId?: string;
  /** Case-insensitive substring of the subject. */
  readonly subject?: string;
  readonly page?: number;
  readonly pageSize?: number;
}

export interface SupportApi {
  list(options?: ListSupportTicketsOptions): Promise<SupportTicketPage>;
}

export function createSupportApi(client: MediChainClient): SupportApi {
  return {
    async list(options = {}) {
      return unwrapPage<SupportTicketPage>(
        await client.GET('/support/tickets', { params: { query: options } }),
      );
    },
  };
}
