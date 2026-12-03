import type {
  ReturnRequestDetail,
  ReturnRequestPage,
  ReturnRequestSummary,
  ReturnStatus,
} from '@medichain/shared-types';

import { unwrap, unwrapPage, type MediChainClient } from '../client';
import type { components } from '../generated/schema';

/**
 * Returns client (B2).
 *
 * The full lifecycle: a buyer raises lines against a delivered order, an
 * approver decides, a warehouse operator receives the goods into stock, and
 * finance issues the GST credit note. The three writes that move stock or money
 * require an `Idempotency-Key`; the unique return/credit-note constraints make a
 * second call a conflict rather than a duplicate document.
 */
export interface ListReturnsOptions {
  readonly status?: ReturnStatus;
  readonly organisationId?: string;
  /** Case-insensitive substring of the reason code. */
  readonly reason?: string;
  readonly page?: number;
  readonly pageSize?: number;
}

export interface ReturnsApi {
  list(options?: ListReturnsOptions): Promise<ReturnRequestPage>;
  /** One request with its lines and, once issued, its credit note. */
  getById(id: string): Promise<ReturnRequestDetail>;
  /** Requires an `Idempotency-Key`; a retry replays the first request. */
  raise(
    body: components['schemas']['RaiseReturnDto'],
    idempotencyKey: string,
  ): Promise<ReturnRequestDetail>;
  approve(id: string, reason?: string): Promise<ReturnRequestSummary>;
  reject(id: string, reason: string): Promise<ReturnRequestSummary>;
  /** Receives the approved goods; requires an `Idempotency-Key`. */
  receive(
    id: string,
    body: components['schemas']['ReceiveReturnDto'],
    idempotencyKey: string,
  ): Promise<ReturnRequestDetail>;
  /** Issues the credit note; requires an `Idempotency-Key`. */
  issueCreditNote(
    id: string,
    body: components['schemas']['CreditNoteReturnDto'],
    idempotencyKey: string,
  ): Promise<ReturnRequestDetail>;
}

export function createReturnsApi(client: MediChainClient): ReturnsApi {
  return {
    async list(options = {}) {
      return unwrapPage<ReturnRequestPage>(
        await client.GET('/returns', { params: { query: options } }),
      );
    },

    async getById(id) {
      return unwrap<ReturnRequestDetail>(
        await client.GET('/returns/{id}', { params: { path: { id } } }),
      );
    },

    async raise(body, idempotencyKey) {
      return unwrap<ReturnRequestDetail>(
        await client.POST('/returns', {
          body,
          params: { header: { 'Idempotency-Key': idempotencyKey } },
        }),
      );
    },

    async approve(id, reason) {
      return unwrap<ReturnRequestSummary>(
        await client.POST('/returns/{id}/approve', {
          params: { path: { id } },
          body: reason === undefined ? {} : { reason },
        }),
      );
    },

    async reject(id, reason) {
      return unwrap<ReturnRequestSummary>(
        await client.POST('/returns/{id}/reject', {
          params: { path: { id } },
          body: { reason },
        }),
      );
    },

    async receive(id, body, idempotencyKey) {
      return unwrap<ReturnRequestDetail>(
        await client.POST('/returns/{id}/receive', {
          params: { path: { id }, header: { 'Idempotency-Key': idempotencyKey } },
          body,
        }),
      );
    },

    async issueCreditNote(id, body, idempotencyKey) {
      return unwrap<ReturnRequestDetail>(
        await client.POST('/returns/{id}/credit-note', {
          params: { path: { id }, header: { 'Idempotency-Key': idempotencyKey } },
          body,
        }),
      );
    },
  };
}
