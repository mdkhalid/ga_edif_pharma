import type { SaltSearchPage, ScheduleClass } from '@medichain/shared-types';

import { unwrapPage, unwrap, type MediChainClient } from '../client';

/**
 * Salt-combination search.
 *
 * The query is a salt expression, not a product name: `Paracetamol + Cetirizine`
 * and `paracetamol,cetirizine` both mean "products containing both". Parsing and
 * matching belong to the salt engine on the server, so nothing here normalises
 * the string — a client that tidies it up would be guessing at a rule the engine
 * already owns.
 */
export interface SearchProductsOptions {
  readonly q: string;
  readonly schedule?: ScheduleClass;
  readonly page?: number;
  readonly pageSize?: number;
}

export interface SearchApi {
  /** Products whose composition matches every salt named in `q`. */
  products(options: SearchProductsOptions): Promise<SaltSearchPage>;
}

/**
 * Semantic product search with embeddings.
 *
 * `q` is free text rather than a salt expression.
 * The response includes the embedding model used, whether the result was
 * `semantic` (cosine similarity) or `lexical` (salt-engine fallback), and a
 * machine-readable `degradedReason` when the AI path was unavailable.
 */
export interface SemanticSearchQuery {
  readonly q: string;
  readonly limit?: number;
  readonly minScore?: number;
}

export interface SemanticSearchResponse {
  readonly query: string;
  readonly mode: 'semantic' | 'lexical';
  readonly degraded: boolean;
  readonly degradedReason: string | null;
  readonly model: string | null;
  readonly results: readonly {
    readonly id: string;
    readonly name: string;
    readonly schedule: ScheduleClass;
    readonly price: string;
    readonly score: number | null;
    readonly exact: boolean;
  }[];
  readonly total: number;
  readonly searchTimeMs: number;
}

export interface ReindexEmbeddingsDto {
  readonly limit?: number;
}

/**
 * Outcome of a bounded semantic-index rebuild. Same shape as the HTTP
 * response body of POST /search/semantic/reindex.
 */
export interface SemanticIndexResult {
  readonly model: string;
  readonly indexed: number;
  readonly unchanged: number;
  readonly remaining: number;
  readonly removed: number;
  readonly tokensUsed: number;
  readonly durationMs: number;
}

export interface SearchApi {
  /** Products whose composition matches every salt named in `q`. */
  products(options: SearchProductsOptions): Promise<SaltSearchPage>;

  /** Semantic product search. Embeds the query and ranks products. */
  semanticSearch(query: SemanticSearchQuery): Promise<SemanticSearchResponse>;

  /** Bounded reindex of stale catalogue embeddings. */
  reindexEmbeddings(dto: ReindexEmbeddingsDto): Promise<SemanticIndexResult>;
}

export function createSearchApi(client: MediChainClient): SearchApi {
  return {
    async products(options) {
      return unwrapPage<SaltSearchPage>(
        await client.GET('/search/products', { params: { query: options } }),
      );
    },

    async semanticSearch(query: SemanticSearchQuery) {
      return await unwrap<SemanticSearchResponse>(
        await client.POST('/search/semantic', {
          body: query as any,
        }),
      );
    },

    async reindexEmbeddings(dto: ReindexEmbeddingsDto) {
      return await unwrap<SemanticIndexResult>(
        await client.POST('/search/semantic/reindex', {
          body: dto as any,
        }),
      );
    },
  };
}
