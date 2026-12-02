import type { DecimalString, OffsetPaginated } from './common';
import type { ProductStatus, ScheduleClass } from './enums';

/**
 * Catalogue response shapes.
 *
 * These live here, and not only in the OpenAPI document, because the document
 * models *request* DTOs and nothing else: each controller authors the
 * `{ data: … }` success envelope itself, so the generator sees a response with
 * no schema and the typed client's `data` is `unknown`. The backend compiles
 * against these interfaces too, which is what stops a fourth copy of the shape
 * from appearing and drifting.
 */

/** A product as it appears in a browse list. */
export interface ProductSummary {
  readonly id: string;
  readonly name: string;
  /** Controlled-substance schedule. `H` and above gate ordering behind a prescription. */
  readonly schedule: ScheduleClass;
  readonly price: DecimalString;
  readonly status: ProductStatus;
  /** Catalogue grouping, or null when uncategorised. */
  readonly categoryId: string | null;
}

/** A product with the fields browse does not need. */
export interface ProductDetail extends ProductSummary {
  /** e.g. `650mg`. Null when the pack has no meaningful strength. */
  readonly strength: string | null;
}

export type ProductPage = OffsetPaginated<ProductSummary>;

/** The result of a create or update: the identity of the row that changed. */
export interface ProductMutationResult {
  readonly id: string;
}

/** One rejected CSV row, with the physical line number the operator can fix. */
export interface ImportProductError {
  /** 1-based line in the uploaded file; 0 for a file-level problem. */
  readonly row: number;
  readonly field: string;
  readonly message: string;
}

/**
 * Outcome of a catalogue import.
 *
 * A dry run never writes and returns the same validation result an apply would.
 * An apply with any error writes nothing: a partially imported catalogue is
 * harder to reason about than a rejected file.
 */
export interface ImportProductsResult {
  readonly dryRun: boolean;
  readonly totalRows: number;
  readonly validRows: number;
  readonly created: number;
  readonly errors: readonly ImportProductError[];
}

/** A catalogue grouping with the number of products assigned to it. */
export interface CategorySummary {
  readonly id: string;
  readonly tenantId: string;
  readonly name: string;
  readonly description: string | null;
  readonly productCount: number;
  /** ISO 8601. */
  readonly createdAt: string;
}

export type CategoryPage = OffsetPaginated<CategorySummary>;

export interface CreateCategoryRequest {
  readonly name: string;
  readonly description?: string;
}

export interface UpdateCategoryRequest {
  readonly name?: string;
  readonly description?: string;
}
