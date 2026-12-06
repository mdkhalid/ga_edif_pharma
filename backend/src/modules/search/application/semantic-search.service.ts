// Phase 5: semantic product search (embedding retrieval).
//
// The contract this service keeps is "search always answers":
//
//   1. Embed the query through the configured provider.
//   2. Compare it with the stored product vectors (cosine similarity).
//   3. Load the live product rows for the top hits.
//
// If any AI step is unavailable — feature off, no key, budget exhausted,
// provider down, index empty — it falls back to the existing salt engine and
// says so in the response. A buyer searching the catalogue must never see an
// outage because a model is unavailable; that is the Phase 5 exit criterion in
// code rather than in a document.
//
// Reindex is the opposite: it *must* fail loudly when AI is unavailable, because
// there is nothing to search until embeddings exist.

import { Inject, Injectable } from '@nestjs/common';

import type { ScheduleClass, SemanticSearchDegradedReason, SemanticSearchResponse, SemanticIndexResult } from '@medichain/shared-types';

import { ValidationFailedError } from '../../../common/exceptions/domain.exception';
import { PRISMA_EXTENDED, type ExtendedPrismaClient } from '../../../database/prisma.service';
import {
  AiBudgetExceededError,
  AiConfigurationError,
  AiDisabledError,
  AiFeatureDisabledError,
  AiInvalidResponseError,
  isDegradableAiError,
} from '../../../infra/ai-providers';
import { AuditService } from '../../audit';
import {
  EmbeddingGeneratorService,
  ProductEmbeddingStore,
  buildProductEmbeddingText,
  cosineSimilarity,
  embeddingContentHash,
  isUsableVector,
  roundScore,
  type EmbeddableProduct,
} from '../../embeddings';
import { SaltEngineService } from '../../salt-engine';

/** Default number of hits returned by a semantic query. */
export const DEFAULT_SEMANTIC_LIMIT = 20;
export const MAX_SEMANTIC_LIMIT = 50;
/** Default minimum cosine similarity. Tuned for OpenAI-style embeddings. */
export const DEFAULT_MIN_SCORE = 0.2;
/** Products embedded per reindex call. Small enough to stay inside a request. */
export const DEFAULT_REINDEX_LIMIT = 100;
export const MAX_REINDEX_LIMIT = 200;

interface ProductRow {
  readonly id: string;
  readonly name: string;
  readonly schedule: string;
  readonly price: string;
}

@Injectable()
export class SemanticSearchService {
  constructor(
    private readonly generator: EmbeddingGeneratorService,
    private readonly store: ProductEmbeddingStore,
    private readonly salts: SaltEngineService,
    private readonly audit: AuditService,
    @Inject(PRISMA_EXTENDED) private readonly prisma: ExtendedPrismaClient,
  ) {}

  async search(
    tenantId: string,
    rawQuery: string,
    options: { readonly limit?: number; readonly minScore?: number } = {},
  ): Promise<SemanticSearchResponse> {
    const query = rawQuery.trim();
    if (query.length === 0) {
      throw new ValidationFailedError('q must not be empty.');
    }

    const startedAt = Date.now();
    const limit = clamp(options.limit ?? DEFAULT_SEMANTIC_LIMIT, 1, MAX_SEMANTIC_LIMIT);
    const minScore = clamp(options.minScore ?? DEFAULT_MIN_SCORE, -1, 1);

    let embedded;
    try {
      embedded = await this.generator.embed([query]);
    } catch (err) {
      if (isDegradableAiError(err)) {
        return this.lexicalFallback(tenantId, query, limit, reasonFor(err), startedAt);
      }
      throw err;
    }

    const queryVector = embedded.vectors[0];
    if (queryVector === undefined || !isUsableVector(queryVector)) {
      return this.lexicalFallback(tenantId, query, limit, 'EMBEDDING_INVALID', startedAt);
    }

    const stored = await this.store.listForModel(embedded.model);
    const comparable = stored.filter((row) => row.dimension === queryVector.length);
    if (comparable.length === 0) {
      // No embeddings for this model, or every row is from a previous vector
      // space. Lexical search is more useful than an empty semantic result.
      return this.lexicalFallback(tenantId, query, limit, 'INDEX_EMPTY', startedAt);
    }

    const ranked = comparable
      .map((row) => ({
        productId: row.productId,
        score: cosineSimilarity(queryVector, row.embedding),
      }))
      .filter((hit) => hit.score >= minScore)
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);

    const products = await this.loadProducts(ranked.map((hit) => hit.productId));
    const results = ranked.flatMap((hit) => {
      const product = products.get(hit.productId);
      if (product === undefined) return [];
      return [
        {
          id: product.id,
          name: product.name,
          schedule: product.schedule as ScheduleClass,
          price: product.price,
          score: roundScore(hit.score),
          exact: false,
        },
      ];
    });

    return {
      query,
      mode: 'semantic',
      degraded: false,
      degradedReason: null,
      model: embedded.model,
      results,
      total: results.length,
      searchTimeMs: Date.now() - startedAt,
    };
  }

  /**
   * Embeds stale products in bounded batches.
   *
   * Idempotent: a second call with nothing stale returns `indexed: 0` and does
   * no provider request. `remaining` tells an operator whether to run it again.
   */
  async reindex(
    tenantId: string,
    actorId: string,
    options: { readonly limit?: number } = {},
  ): Promise<SemanticIndexResult> {
    const startedAt = Date.now();
    const limit = clamp(options.limit ?? DEFAULT_REINDEX_LIMIT, 1, MAX_REINDEX_LIMIT);
    const model = this.generator.model;

    const products = await this.prisma.product.findMany({
      where: { status: 'ACTIVE' },
      select: {
        id: true,
        name: true,
        description: true,
        strength: true,
        saltAliases: true,
        compositionNames: true,
        compositionKey: true,
      },
      orderBy: { updatedAt: 'asc' },
    });

    const texts = new Map<string, string>();
    const stale: EmbeddableProduct[] = [];
    const state = await this.store.indexState(products.map((product) => product.id));

    for (const product of products) {
      const text = buildProductEmbeddingText(product);
      texts.set(product.id, text);
      const current = state.get(product.id);
      if (
        current === undefined ||
        current.model !== model ||
        current.contentHash !== embeddingContentHash(text)
      ) {
        stale.push(product);
      }
    }

    const batch = stale.slice(0, limit);
    let indexed = 0;
    let tokensUsed = 0;

    if (batch.length > 0) {
      const embedded = await this.generator.embed(
        batch.map((product) => texts.get(product.id) as string),
      );

      const rows = batch.map((product, index) => {
        const vector = embedded.vectors[index];
        if (vector === undefined) {
          throw new AiInvalidResponseError(
            embedded.provider.length > 0 ? embedded.provider : 'ai',
            'embedding batch was shorter than the input batch',
          );
        }
        return {
          productId: product.id,
          model: embedded.model,
          dimension: vector.length,
          contentHash: embeddingContentHash(texts.get(product.id) as string),
          embedding: vector,
        };
      });

      await this.store.upsertMany(tenantId, rows);
      indexed = rows.length;
      tokensUsed = embedded.tokensUsed;
    }

    const removed = await this.store.deleteForProductsNotIn(
      products.map((product) => product.id),
      model,
    );

    const result: SemanticIndexResult = {
      model,
      indexed,
      unchanged: products.length - stale.length,
      remaining: stale.length - indexed,
      removed,
      tokensUsed,
      durationMs: Date.now() - startedAt,
    };

    await this.audit.record({
      tenantId,
      action: 'ai.semantic_index.rebuilt',
      entity: 'SearchIndex',
      actorId,
      // Counts and the model name only. Product text can contain health claims
      // and the audit log is immutable, so it must not become a copy of the
      // catalogue.
      metadata: { ...result },
    });

    return result;
  }

  private async lexicalFallback(
    tenantId: string,
    query: string,
    limit: number,
    reason: SemanticSearchDegradedReason,
    startedAt: number,
  ): Promise<SemanticSearchResponse> {
    const page = await this.salts.search(tenantId, query, { page: 1, pageSize: limit });

    return {
      query,
      mode: 'lexical',
      degraded: true,
      degradedReason: reason,
      model: null,
      results: page.data.map((row) => ({
        id: row.id,
        name: row.name,
        schedule: row.schedule as ScheduleClass,
        price: row.price,
        score: null,
        exact: row.exact,
      })),
      total: page.meta.total,
      searchTimeMs: Date.now() - startedAt,
    };
  }

  private async loadProducts(productIds: readonly string[]): Promise<Map<string, ProductRow>> {
    if (productIds.length === 0) return new Map();

    const rows = await this.prisma.product.findMany({
      where: { id: { in: [...productIds] }, status: 'ACTIVE' },
      select: { id: true, name: true, schedule: true, price: true },
    });

    return new Map(
      rows.map((row) => [
        row.id,
        {
          id: row.id,
          name: row.name,
          schedule: row.schedule,
          price: row.price.toString(),
        },
      ]),
    );
  }
}

function reasonFor(err: unknown): SemanticSearchDegradedReason {
  if (err instanceof AiFeatureDisabledError) return 'FEATURE_DISABLED';
  if (err instanceof AiDisabledError) return 'AI_DISABLED';
  if (err instanceof AiBudgetExceededError) return 'BUDGET_EXHAUSTED';
  if (err instanceof AiConfigurationError) return 'AI_NOT_CONFIGURED';
  // Rate limits, outages and malformed provider responses all mean the same
  // thing to a buyer: the AI path is not available right now.
  return 'AI_UNAVAILABLE';
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}
