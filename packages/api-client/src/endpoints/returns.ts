import type { ReturnRequestPage, ReturnStatus } from '@medichain/shared-types';

import { unwrapPage, type MediChainClient } from '../client';

/**
 * Read-only returns client (B2).
 *
 * There is no approve, receive or credit method: those change stock and money
 * and belong to an audited write slice. Keeping the client narrow makes that
 * boundary visible to every consumer.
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
}

export function createReturnsApi(client: MediChainClient): ReturnsApi {
  return {
    async list(options = {}) {
      return unwrapPage<ReturnRequestPage>(
        await client.GET('/returns', { params: { query: options } }),
      );
    },
  };
}
