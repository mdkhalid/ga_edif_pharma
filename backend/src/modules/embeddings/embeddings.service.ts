// Phase 5: Intelligence — product embedding store.
//
// The store is deliberately small: it owns persistence and the tenant-scoped
// queries, and nothing else. Similarity maths lives in `domain/vector.ts` and
// provider calls live in `application/embedding-generator.service.ts`, so each
// piece can be tested without the other two.
//
// Why PostgreSQL arrays rather than pgvector: the schema must apply on a stock
// PostgreSQL instance, and a catalogue of this size (tens of thousands of rows,
// one model at a time) is comfortably scanned in process. The store interface is
// the seam to swap in a vector database when that stops being true.

import { Inject, Injectable } from '@nestjs/common';

import { PRISMA_EXTENDED, type ExtendedPrismaClient } from '../../database/prisma.service';
import type { EmbeddingVector, StoredProductEmbedding } from './domain/embedding.types';

export interface ProductEmbeddingUpsert {
  readonly productId: string;
  readonly model: string;
  readonly dimension: number;
  readonly contentHash: string;
  readonly embedding: EmbeddingVector;
}

interface IndexState {
  readonly model: string;
  readonly contentHash: string;
}

@Injectable()
export class ProductEmbeddingStore {
  constructor(@Inject(PRISMA_EXTENDED) private readonly prisma: ExtendedPrismaClient) {}

  /**
   * Every usable embedding for the active model.
   *
   * The tenant filter is injected by the Prisma extension; the model filter is
   * explicit, because embeddings from a previous model have a different vector
   * space and must never be compared with a new query vector.
   */
  async listForModel(model: string): Promise<readonly StoredProductEmbedding[]> {
    const rows = await this.prisma.productEmbedding.findMany({
      where: { model },
      select: {
        productId: true,
        model: true,
        dimension: true,
        contentHash: true,
        embedding: true,
        updatedAt: true,
      },
    });

    return rows.map((row) => ({
      productId: row.productId,
      model: row.model,
      dimension: row.dimension,
      contentHash: row.contentHash,
      embedding: row.embedding,
      updatedAt: row.updatedAt,
    }));
  }

  /** Current model + content digest for the products in `productIds`. */
  async indexState(productIds: readonly string[]): Promise<Map<string, IndexState>> {
    if (productIds.length === 0) return new Map();

    const rows = await this.prisma.productEmbedding.findMany({
      where: { productId: { in: [...productIds] } },
      select: { productId: true, model: true, contentHash: true },
    });

    return new Map(
      rows.map((row) => [row.productId, { model: row.model, contentHash: row.contentHash }]),
    );
  }

  /** Creates or replaces one row per product. Idempotent. */
  async upsertMany(
    tenantId: string,
    entries: readonly ProductEmbeddingUpsert[],
  ): Promise<void> {
    if (entries.length === 0) return;

    await Promise.all(
      entries.map((entry) =>
        this.prisma.productEmbedding.upsert({
          where: { productId: entry.productId },
          create: {
            // The scoping extension overwrites this with the tenant from the
            // request context. Passing it explicitly satisfies Prisma's create
            // type and makes the value visible at the call site.
            tenantId,
            productId: entry.productId,
            model: entry.model,
            dimension: entry.dimension,
            contentHash: entry.contentHash,
            embedding: [...entry.embedding],
          },
          update: {
            model: entry.model,
            dimension: entry.dimension,
            contentHash: entry.contentHash,
            embedding: [...entry.embedding],
          },
        }),
      ),
    );
  }

  /** Number of embeddings for a model in this tenant. */
  async countForModel(model: string): Promise<number> {
    return this.prisma.productEmbedding.count({ where: { model } });
  }

  /**
   * Drops rows for products that no longer exist or are no longer active.
   *
   * Called by a full reindex so a deleted product cannot keep appearing in
   * semantic results. Returns the number of rows removed.
   */
  async deleteForProductsNotIn(
    activeProductIds: readonly string[],
    model: string,
  ): Promise<number> {
    const result = await this.prisma.productEmbedding.deleteMany({
      where: { model, productId: { notIn: [...activeProductIds] } },
    });
    return result.count;
  }
}

export type {
  DeleteEmbedding,
  EmbeddingConfig,
  EmbeddingMatch,
  EmbeddingMetadata,
  EmbeddingVector,
  QueryEmbeddings,
  RagQuery,
  RagQueryBatchResult,
  RagQueryResult,
  StoredProductEmbedding,
  UpsertEmbedding,
  VectorDrive,
} from './domain/embedding.types';
