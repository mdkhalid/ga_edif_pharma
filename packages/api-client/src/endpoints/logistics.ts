import type { ShipmentPage, ShipmentStatus } from '@medichain/shared-types';

import { unwrapPage, type MediChainClient } from '../client';

/**
 * Read-only logistics client (B2).
 *
 * There is no create, dispatch or deliver method: those change stock and order
 * status and belong to an audited write slice. Keeping the client narrow makes
 * that boundary visible to every consumer.
 */
export interface ListShipmentsOptions {
  readonly status?: ShipmentStatus;
  readonly organisationId?: string;
  readonly orderId?: string;
  /** Case-insensitive substring of the tracking number. */
  readonly trackingNumber?: string;
  readonly page?: number;
  readonly pageSize?: number;
}

export interface LogisticsApi {
  list(options?: ListShipmentsOptions): Promise<ShipmentPage>;
}

export function createLogisticsApi(client: MediChainClient): LogisticsApi {
  return {
    async list(options = {}) {
      return unwrapPage<ShipmentPage>(
        await client.GET('/logistics/shipments', { params: { query: options } }),
      );
    },
  };
}
