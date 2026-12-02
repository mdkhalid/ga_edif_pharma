import type {
  CreateSupportTicketRequest,
  SupportThread,
  SupportTicketCategory,
  SupportTicketPage,
  SupportTicketPriority,
  SupportTicketStatus,
  SupportTicketSummary,
} from '@medichain/shared-types';

import { unwrap, unwrapPage, type MediChainClient } from '../client';

/**
 * Support-ticket client.
 *
 * Two audiences share this client:
 *
 *   - the staff methods (`list`, `getThread`, `reply`, `assign`, `changeStatus`)
 *     are `support:manage`;
 *   - the buyer methods (`raise`, `listMine`, `getMyThread`, `replyToMine`) act
 *     on the caller's own organisation, and internal notes never appear in their
 *     responses.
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

export interface ListMySupportTicketsOptions {
  readonly status?: SupportTicketStatus;
  readonly page?: number;
  readonly pageSize?: number;
}

export interface SupportApi {
  list(options?: ListSupportTicketsOptions): Promise<SupportTicketPage>;
  getThread(id: string): Promise<SupportThread>;
  reply(id: string, body: string, internal?: boolean): Promise<SupportThread>;
  assign(id: string, assigneeId: string): Promise<SupportTicketSummary>;
  changeStatus(
    id: string,
    status: SupportTicketStatus,
    note?: string,
  ): Promise<SupportTicketSummary>;

  /** Raises a ticket for the caller's organisation. */
  raise(input: CreateSupportTicketRequest): Promise<SupportTicketSummary>;
  listMine(options?: ListMySupportTicketsOptions): Promise<SupportTicketPage>;
  getMyThread(id: string): Promise<SupportThread>;
  replyToMine(id: string, body: string): Promise<SupportThread>;
}

export function createSupportApi(client: MediChainClient): SupportApi {
  return {
    async list(options = {}) {
      return unwrapPage<SupportTicketPage>(
        await client.GET('/support/tickets', { params: { query: options } }),
      );
    },

    async getThread(id) {
      return unwrap<SupportThread>(
        await client.GET('/support/tickets/{id}', { params: { path: { id } } }),
      );
    },

    async reply(id, body, internal) {
      return unwrap<SupportThread>(
        await client.POST('/support/tickets/{id}/messages', {
          params: { path: { id } },
          body: { body, internal: internal ?? false },
        }),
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

    async raise(input) {
      return unwrap<SupportTicketSummary>(
        await client.POST('/support/tickets', {
          body: {
            subject: input.subject,
            ...(input.category === undefined ? {} : { category: input.category }),
            ...(input.priority === undefined ? {} : { priority: input.priority }),
            ...(input.orderId === undefined ? {} : { orderId: input.orderId }),
            ...(input.description === undefined ? {} : { description: input.description }),
          },
        }),
      );
    },

    async listMine(options = {}) {
      return unwrapPage<SupportTicketPage>(
        await client.GET('/support/tickets/mine', { params: { query: options } }),
      );
    },

    async getMyThread(id) {
      return unwrap<SupportThread>(
        await client.GET('/support/tickets/mine/{id}', { params: { path: { id } } }),
      );
    },

    async replyToMine(id, body) {
      return unwrap<SupportThread>(
        await client.POST('/support/tickets/mine/{id}/messages', {
          params: { path: { id } },
          body: { body, internal: false },
        }),
      );
    },
  };
}
