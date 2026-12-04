import type {
  CreateShipmentRequest,
  DispatchShipmentRequest,
  RecordPodRequest,
  ShipmentPage,
  ShipmentStatus,
  ShipmentSummary,
} from '@medichain/shared-types';

import { unwrap, unwrapPage, type MediChainClient } from '../client';

/**
 * Logistics client (B2).
 *
 * The reads are the viewer; the writes record the shipment lifecycle. Dispatch
 * and delivery propagate the order's status on the server; stock is not moved,
 * because a shipment carries no line quantities.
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

/** The buyer view has no organisation filter — that comes from the session. */
export type ListMyShipmentsOptions = Omit<ListShipmentsOptions, 'organisationId'>;

export interface LogisticsApi {
  list(options?: ListShipmentsOptions): Promise<ShipmentPage>;
  /** Buyer view: only the caller's own organisation's shipments. */
  mine(options?: ListMyShipmentsOptions): Promise<ShipmentPage>;
  create(input: CreateShipmentRequest): Promise<ShipmentSummary>;
  dispatch(id: string, input?: DispatchShipmentRequest): Promise<ShipmentSummary>;
  changeStatus(
    id: string,
    status: ShipmentStatus,
    failureReason?: string,
    note?: string,
  ): Promise<ShipmentSummary>;
  /** Generates (or replays) the consignment's e-way bill. */
  generateEwayBill(id: string): Promise<ShipmentSummary>;
  /** Records (or replays) proof of delivery on a delivered consignment. */
  recordPod(id: string, input: RecordPodRequest): Promise<ShipmentSummary>;
}

export function createLogisticsApi(client: MediChainClient): LogisticsApi {
  return {
    async list(options = {}) {
      return unwrapPage<ShipmentPage>(
        await client.GET('/logistics/shipments', { params: { query: options } }),
      );
    },

    async mine(options = {}) {
      return unwrapPage<ShipmentPage>(
        await client.GET('/logistics/shipments/mine', { params: { query: options } }),
      );
    },

    async create(input) {
      // The shared request type is readonly; the generated body type is
      // mutable. Copying the array is cheaper than widening the contract.
      const { lines, ...rest } = input;
      return unwrap<ShipmentSummary>(
        await client.POST('/logistics/shipments', {
          body: {
            ...rest,
            ...(lines === undefined ? {} : { lines: lines.map((line) => ({ ...line })) }),
          },
        }),
      );
    },

    async dispatch(id, input = {}) {
      return unwrap<ShipmentSummary>(
        await client.POST('/logistics/shipments/{id}/dispatch', {
          params: { path: { id } },
          body: input,
        }),
      );
    },

    async changeStatus(id, status, failureReason, note) {
      return unwrap<ShipmentSummary>(
        await client.POST('/logistics/shipments/{id}/status', {
          params: { path: { id } },
          body: {
            status,
            ...(failureReason === undefined ? {} : { failureReason }),
            ...(note === undefined ? {} : { note }),
          },
        }),
      );
    },

    async generateEwayBill(id) {
      return unwrap<ShipmentSummary>(
        await client.POST('/logistics/shipments/{id}/eway-bill', {
          params: { path: { id } },
        }),
      );
    },

    async recordPod(id, input) {
      return unwrap<ShipmentSummary>(
        await client.POST('/logistics/shipments/{id}/pod', {
          params: { path: { id } },
          body: input,
        }),
      );
    },
  };
}
