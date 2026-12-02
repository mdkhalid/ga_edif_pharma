import type { ReturnRequestPage, ReturnRequestSummary, ReturnStatus } from '@medichain/shared-types';

import { unwrap, unwrapPage, type MediChainClient } from '../client';

/**
 * Returns client (B2).
 *
 * The reads are the viewer; the writes are approve/reject decisions only.
 * Receiving the goods and crediting the buyer change stock and money and need a
 * line-level return model, so they are not exposed yet.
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
  approve(id: string, reason?: string): Promise<ReturnRequestSummary>;
  reject(id: string, reason: string): Promise<ReturnRequestSummary>;
}

export function createReturnsApi(client: MediChainClient): ReturnsApi {
  return {
    async list(options = {}) {
      return unwrapPage<ReturnRequestPage>(
        await client.GET('/returns', { params: { query: options } }),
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
  };
}
