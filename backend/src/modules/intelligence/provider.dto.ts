// Provider contract DTOs for Phase 5: Intelligence.
//
// These shapes mirror the upstream API contract (OpenAPI spec) so that
// contract-validation tooling can verify the generated client against
// the specification. When FF_PROVIDER_CONTRACTS_ENABLED is toggled on,
// the client generator runs these DTOs through the OpenAPI validator.
import type { DecimalString } from '@medichain/shared-types';

/**
 * Provider Notification status response.
 *
 * Mirrors the shape returned by POST /notifications/{id}/read (or the
 * equivalent provider endpoint) so the contract suite can assert that
 * the generated client serialises/deserialises correctly.
 */
export interface ProviderNotificationStatus {
  readonly id: string;
  readonly tenantId: string;
  readonly organisationId: string;
  readonly status: 'UNREAD' | 'READ' | 'ARCHIVED';
  readonly type: 'ORDER' | 'INVOICE' | 'CREDIT note' | 'RETURN';
  readonly relatedId: string; // e.g. orderId, invoiceId
  readonly createdAt: string;
  readonly readAt?: string;
  readonly metadata?: Record<string, string>;
}

/**
 * Provider price-list sync request.
 *
 * Shape for syncing a price list from an external provider (e.g. a
 * purchasing cooperative or bulk distributor). When
 * FF_PROVIDER_CONTRACTS_ENABLED is on the generated client's
 * `listPriceLists`/`upsertPriceList` methods are validated against
 * this shape and the OpenAPI spec.
 */
export interface ProviderPriceListSync {
  readonly priceListId: string;
  readonly tenantId: string;
  readonly organisationId: string;
  readonly name: string;
  readonly effectiveFrom: string; // ISO-8601 date
  readonly effectiveTo: string | null;
  readonly status: 'DRAFT' | 'ACTIVE' | 'ARCHIVED';
  readonly lines: ProviderPriceListLine[];
}

export interface ProviderPriceListLine {
  readonly productId: string;
  readonly hsnCode?: string;
  readonly unitPrice: DecimalString;
  readonly discountPercent?: DecimalString;
  readonly minQty?: number;
}

/**
 * Provider salt-composition search request.
 *
 * Mirrors the salt-engine search endpoint shape. When the
 * FF_RAG_ENABLED flag is on, the embedding retrieval pipeline may
 * query a provider for salt-composition matches; this DTO ensures
 * the contract validator does not flag a shape mismatch.
 */
export interface ProviderSaltSearch {
  readonly query: string; // e.g. "cetirizine + paracetamol"
  readonly limit?: number;
  readonly exact?: boolean;
  readonly filters?: {
    readonly hsnCode?: string;
    readonly strength?: string;
  };
}

export type { DecimalString };
