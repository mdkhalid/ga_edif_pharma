import type {
  SupportTicketCategory,
  SupportTicketPage,
  SupportTicketPriority,
  SupportTicketStatus,
  SupportTicketSummary,
} from '@medichain/shared-types';

import { unwrap, unwrapPage, type MediChainClient } from '../client';

/**
 * Support-ticket client (B2).
 *
 * The reads are the viewer; the writes are assignment and status movement, both
 * audited server-side. Raising a ticket from the buyer side and replying in a
 * thread are a separate surface.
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
  assign(id: string, assigneeId: string): Promise<SupportTicketSummary>;
  changeStatus(
    id: string,
    status: SupportTicketStatus,
    note?: string,
  ): Promise<SupportTicketSummary>;
}

export function createSupportApi(client: MediChainClient): SupportApi {
  return {
    async list(options = {}) {
      return unwrapPage<SupportTicketPage>(
        await client.GET('/support/tickets', { params: { query: options } }),
      );
    },

    async assign(id, assigneeId) {
      return unwrap<SupportTicketSummary>(
        await client.POST('/support/tickets/{id}/assign', {
          params: { path: { id } },
          body: { assigneeId },
        }),
      );
    },

    async changeStatus(id, status, note) {
      return unwrap<SupportTicketSummary>(
        await client.POST('/support/tickets/{id}/status', {
          params: { path: { id } },
          body: { status, ...(note === undefined ? {} : { note }) },
        }),
      );
    },
  };
}
