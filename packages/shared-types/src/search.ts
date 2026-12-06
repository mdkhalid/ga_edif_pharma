import type { DecimalString, OffsetPaginated } from './common';
import type { ScheduleClass } from './enums';

/** A hit from a salt-combination search. */
export interface SaltSearchResult {
  readonly id: string;
  readonly name: string;
  readonly schedule: ScheduleClass;
  readonly price: DecimalString;
  /**
   * The product's canonical composition key matched the query exactly, rather
   * than merely containing all the requested salts.
   *
   * `Paracetamol + Cetirizine` can be answered by a product whose key is
   * `cetirizine+paracetamol` (exact, same ingredients) and by one that also
   * contains phenylephrine (a superset). Only the first is what the pharmacist
   * asked for, so the two are ranked differently and the client can say which
   * it is showing.
   */
  readonly exact: boolean;
}

export type SaltSearchPage = OffsetPaginated<SaltSearchResult>;

/**
 * How a semantic-search request was answered.
 *
 * `semantic` means embeddings were compared; `lexical` means the AI path was
 * unavailable and the salt engine answered instead. The distinction is explicit
 * so a client can tell the buyer *why* the results look the way they do rather
 * than silently presenting a fallback as AI output.
 */
export type SemanticSearchMode = 'semantic' | 'lexical';

/**
 * Why a semantic request fell back to lexical search.
 *
 * These are stable, machine-readable reasons. The UI maps them to copy; logs and
 * metrics aggregate them without parsing prose.
 */
export type SemanticSearchDegradedReason =
  | 'FEATURE_DISABLED'
  | 'AI_DISABLED'
  | 'AI_NOT_CONFIGURED'
  | 'BUDGET_EXHAUSTED'
  | 'AI_UNAVAILABLE'
  | 'INDEX_EMPTY'
  | 'EMBEDDING_INVALID';

/** One hit from semantic search. `score` is null for a lexical fallback. */
export interface SemanticSearchHit {
  readonly id: string;
  readonly name: string;
  readonly schedule: ScheduleClass;
  readonly price: DecimalString;
  /** Cosine similarity in `[-1, 1]`, or null when the result is lexical. */
  readonly score: number | null;
  /** True only for a lexical fallback whose composition matched exactly. */
  readonly exact: boolean;
}

/** The answer to `GET /search/semantic`. Search always returns something usable. */
export interface SemanticSearchResponse {
  readonly query: string;
  readonly mode: SemanticSearchMode;
  readonly degraded: boolean;
  readonly degradedReason: SemanticSearchDegradedReason | null;
  /** Embedding model that produced the query vector, or null for a fallback. */
  readonly model: string | null;
  readonly results: readonly SemanticSearchHit[];
  /** `results.length` for semantic mode; the lexical total for a fallback. */
  readonly total: number;
  readonly searchTimeMs: number;
}

/** Outcome of a bounded semantic-index rebuild. */
export interface SemanticIndexResult {
  readonly model: string;
  /** Products embedded in this call. */
  readonly indexed: number;
  /** Products already up to date with the current model and text. */
  readonly unchanged: number;
  /** Products still stale after this call; run it again to continue. */
  readonly remaining: number;
  /** Embeddings removed because the product is gone or inactive. */
  readonly removed: number;
  readonly tokensUsed: number;
  readonly durationMs: number;
}
