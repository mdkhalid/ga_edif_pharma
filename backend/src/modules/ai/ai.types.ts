// Phase 5: Intelligence module — AI provider registry, metering and RAG types.
//
// This module centralises AI provider configuration, key management,
// per-feature binding, usage metering, and budget caps. Concrete provider
// adapters live in `src/infra/ai-providers` and are selected through the
// `AiProviderRegistry` below.
//
// Provider DTOs (mirroring upstream contracts) live in
// @medichain/backend/src/modules/intelligence/provider.dto.ts.
// Embedding / vector-store types live in
// @medichain/backend/src/modules/embeddings/embeddings.service.ts.
//
// When FF_RAG_ENABLED is on, the embeddings service is active.
// When FF_PROVIDER_CONTRACTS_ENABLED is on, the generated client's
// contract suite validates these shapes against the OpenAPI spec.
// When FF_EXPLAINABILITY_SURFACE_ENABLED is on, audit entries can be
// rendered into a consumer-friendly UI surface.

import { randomUUID } from 'node:crypto';

import {
  AiBudgetExceededError,
  AiConfigurationError,
  AiDisabledError,
  AiFeatureDisabledError,
} from '../../infra/ai-providers';

/**
 * Provider identity — used for registry lookup and key rotation.
 * An operator can switch the active provider at runtime with no code
 * redeploy and no service restart; the change is live within 30 s.
 */
export type AiProvider = 'openai' | 'anthropic' | 'google' | 'bedrock' | 'local' | string;

/** Runtime configuration for a single AI provider. */
export interface AiProviderConfig {
  readonly provider: AiProvider;
  readonly apiKey: string;
  readonly endpoint?: string;
  readonly model: string;
  readonly maxTokens?: number;
  readonly temperature?: number;
  readonly costPerToken?: number; // in platform currency (paisa)
  readonly budgetCapPerMonth?: number; // null/undefined = no cap
  readonly features: ReadonlyArray<AiFeature>;
}

/** AI features that can be individually enabled/disabled per feature flag. */
export type AiFeature =
  | 'prescription_ocr'
  | 'semantic_search'
  | 'demand_forecasting'
  | 'reorder_suggestions'
  | 'description_enrichment'
  | 'duplicate_detection'
  | 'embedding_retrieval'
  | string;

/** Summary of an AI call for metering and audit. */
export interface AiCallMetadata {
  readonly feature: AiFeature;
  readonly provider: AiProvider;
  readonly model: string;
  readonly tokensUsed: number;
  readonly tokensCost: number; // in paisa (may be fractional)
  readonly latencyMs: number;
  readonly timestamp: string;
  readonly requestId?: string;
}

/** Result of an AI call, carrying the metadata needed for metering. */
export interface AiCallResult<T = unknown> {
  readonly data: T;
  readonly metadata: AiCallMetadata;
}

/**
 * What an AI call site returns to `callAiProvider`.
 *
 * `tokensUsed` is reported by the provider (prompt + completion); `tokensCost`
 * is omitted unless a caller needs to override the registry's rate. The data is
 * kept separate from the meter so callers never have to shape their payload
 * around billing.
 */
export interface AiCallOutcome<T> {
  readonly data: T;
  readonly tokensUsed?: number;
  readonly tokensCost?: number;
  readonly model?: string;
}

/** Error information for a failed AI call. */
export interface AiCallError {
  readonly type: string;
  readonly message: string;
  readonly code?: string;
  readonly retryable: boolean;
}

/** Aggregated metering for one feature, queryable by the admin API. */
export interface AiFeatureUsage {
  readonly feature: AiFeature;
  readonly calls: number;
  readonly failures: number;
  readonly tokensUsed: number;
  readonly tokensCost: number;
  readonly averageLatencyMs: number;
  readonly lastCalledAt: string | null;
}

interface MutableUsage {
  calls: number;
  failures: number;
  tokensUsed: number;
  tokensCost: number;
  latencyTotalMs: number;
  lastCalledAt: string | null;
}

/**
 * In-process usage ledger.
 *
 * Every call — success or failure — is recorded here, so the admin usage
 * endpoint can answer "tokens, cost and latency by feature". It is deliberately
 * bounded in meaning: the counters reset when the process restarts and are not
 * shared between replicas. Persisting them is a separate slice; pretending a
 * `platform_setting` row is a time-series would be worse than saying so.
 */
export class AiUsageLedger {
  private readonly byFeature = new Map<AiFeature, MutableUsage>();

  record(metadata: AiCallMetadata, success: boolean): void {
    const current = this.byFeature.get(metadata.feature) ?? {
      calls: 0,
      failures: 0,
      tokensUsed: 0,
      tokensCost: 0,
      latencyTotalMs: 0,
      lastCalledAt: null,
    };

    current.calls += 1;
    if (!success) current.failures += 1;
    current.tokensUsed += metadata.tokensUsed;
    current.tokensCost += metadata.tokensCost;
    current.latencyTotalMs += metadata.latencyMs;
    current.lastCalledAt = metadata.timestamp;

    this.byFeature.set(metadata.feature, current);
  }

  snapshot(): readonly AiFeatureUsage[] {
    return Array.from(this.byFeature.entries())
      .map(([feature, usage]) => ({
        feature,
        calls: usage.calls,
        failures: usage.failures,
        tokensUsed: usage.tokensUsed,
        tokensCost: usage.tokensCost,
        averageLatencyMs:
          usage.calls === 0 ? 0 : Math.round(usage.latencyTotalMs / usage.calls),
        lastCalledAt: usage.lastCalledAt,
      }))
      .sort((a, b) => a.feature.localeCompare(b.feature));
  }

  reset(): void {
    this.byFeature.clear();
  }
}

export const aiUsageLedger = new AiUsageLedger();

// -------------------------------------------------------------------
// Provider registry — maps provider names to their config and status.
// Runtime values live in the `feature_flag` table; bootstrap defaults
// are in AppConfigService.bootstrapFlags. An operator can update these
// live via the admin portal or API, and the change takes effect
// immediately (no redeploy/restart).
// -------------------------------------------------------------------

/** Registry entry for an AI provider. */
export interface AiProviderRegistryEntry {
  readonly provider: AiProvider;
  readonly config: AiProviderConfig;
  readonly enabled: boolean;
  readonly lastRotatedAt?: string;
  /** Number of AI calls made in the current session. */
  callCountThisSession: number;
  /** Amount spent (in paisa) in the current session. */
  budgetSpentThisMonth: number;
  /** Optional metadata from the most recent AI call. */
  lastCallMetadata?: AiCallMetadata;
}

// =====================================================================
// AiProviderRegistry — managed registry of AI providers with their
// configuration, enablement state, and per-session metering counters.
// =====================================================================

export class AiProviderRegistry {
  private entries: Map<AiProvider, AiProviderRegistryEntry> = new Map();

  /** Register (or replace) a provider with its configuration. */
  register(provider: AiProvider, config: AiProviderConfig, enabled: boolean = true): void {
    this.entries.set(provider, {
      provider,
      config,
      enabled,
      callCountThisSession: 0,
      budgetSpentThisMonth: 0,
    });
  }

  /**
   * Update an existing provider's config/enabled state without resetting its
   * metering counters.
   *
   * The runtime calls this on every settings refresh. Using `register` there
   * would silently zero the session's call count and spend on every request.
   */
  configure(provider: AiProvider, config: AiProviderConfig, enabled: boolean): void {
    const existing = this.entries.get(provider);
    if (existing === undefined) {
      this.register(provider, config, enabled);
      return;
    }
    this.entries.set(provider, { ...existing, provider, config, enabled });
  }

  /** Get the config for a provider, or undefined if not registered. */
  getConfig(provider: AiProvider): AiProviderConfig | undefined {
    return this.entries.get(provider)?.config;
  }

  /** Check whether a provider is enabled. */
  isEnabled(provider: AiProvider): boolean {
    return this.entries.get(provider)?.enabled ?? false;
  }

  /** Get an entry by provider name. */
  getEntry(provider: AiProvider): AiProviderRegistryEntry | undefined {
    return this.entries.get(provider);
  }

  /** Get all entries (read-only view for external consumers). */
  getAllEntries(): readonly AiProviderRegistryEntry[] {
    return Array.from(this.entries.values());
  }

  /** Increment call count and budget spending for a provider. */
  incrementCalls(provider: AiProvider, cost: number): void {
    const entry = this.entries.get(provider);
    if (entry) {
      entry.callCountThisSession++;
      entry.budgetSpentThisMonth += cost;
    }
  }

  /**
   * Replace a provider's API key in-process without re-registering it.
   *
   * This is the low-level primitive. The admin rotation path goes through
   * `AiSettingsService` instead (encrypt, persist, evict the cache), because a
   * registry-only change would be undone by the next `configure()`. It remains
   * here for tests and for a future in-memory provider that has no at-rest
   * credential. The entry's counters are preserved.
   */
  rotateKey(provider: AiProvider, apiKey: string): void {
    const entry = this.entries.get(provider);
    if (!entry) return;
    this.entries.set(provider, {
      ...entry,
      config: { ...entry.config, apiKey },
      lastRotatedAt: new Date().toISOString(),
    });
  }

  /** Remove a provider (admin deletes it, or a test cleans up). */
  unregister(provider: AiProvider): boolean {
    return this.entries.delete(provider);
  }

  /** Reset session-wide counters (e.g. at month boundary). */
  resetSessionCounters(): void {
    this.entries.forEach((entry) => {
      entry.callCountThisSession = 0;
      entry.budgetSpentThisMonth = 0;
    });
  }
}

// Export a convenient singleton instance for immediate use.
export const providerRegistry = new AiProviderRegistry();

// =====================================================================
// Embedding / vector-store types — re-exported from embeddings service
// =====================================================================

import type { EmbeddingVector, EmbeddingMetadata } from '@medichain/backend/src/modules/embeddings/embeddings.service';

/** =====================================================================
 * RAG (Retrieval-Augmented Generation) Pipeline — Feature: embedding_retrieval
 *
 * Provides nearest-neighbour search over salt composition embeddings
 * to find medically similar products. When FF_RAG_ENABLED is enabled,
 * the embeddings service can query the vector store for nearest
 * neighbours based on a query vector.
// ===================================================================== */

/** Query parameters for RAG nearest-neighbour search. */
export interface RagQuery {
  readonly vector: EmbeddingVector;
  readonly limit?: number; // max results (default: 10)
  readonly threshold?: number; // min similarity score (0–1)
  readonly filter?: {
    readonly hsnCode?: string;
    readonly strength?: string;
  };
}

/** Result of a RAG query with product matching. */
export interface RagQueryResult {
  readonly id: string; // vector ID in the store
  readonly productId: string;
  readonly saltComposition: string;
  readonly hsnCode?: string;
  readonly strength?: string;
  readonly score: number; // similarity distance score
  readonly embedding: EmbeddingVector;
  readonly metadata: EmbeddingMetadata;
}

/** Batch RAG query results. */
export interface RagQueryBatchResult {
  readonly results: readonly RagQueryResult[];
  readonly searchTimeMs: number;
  readonly totalVectorsSearched: number;
  readonly avgScore: number;
}

// =====================================================================
// High-level helper: call an AI provider with metering and error handling.
// =====================================================================

/**
 * Execute an AI call against a registered provider with full metering.
 *
 * Ordering matters:
 *   1. Registration / enablement / feature gate — fail before spending money.
 *   2. Budget gate — an exhausted budget never even reaches the provider.
 *   3. The call itself.
 *   4. Meter tokens, cost and latency from the provider's own usage figures.
 *
 * Errors are rethrown unchanged. `callAiProvider` never fabricates a result:
 * a caller that wants graceful degradation decides what to do, and the AI
 * feature helpers translate these into a degraded response.
 *
 * @param provider The registered provider name
 * @param feature The AI feature being invoked
 * @param fn performs the provider call and reports its token usage
 */
export async function callAiProvider<T>(
  provider: AiProvider,
  feature: AiFeature,
  fn: () => Promise<AiCallOutcome<T>>,
): Promise<AiCallResult<T>> {
  const entry = providerRegistry.getEntry(provider);
  if (!entry) {
    throw new AiConfigurationError(`AI provider "${provider}" is not registered.`);
  }
  if (!entry.enabled) {
    throw new AiDisabledError(provider);
  }
  if (!entry.config.features.includes(feature)) {
    throw new AiFeatureDisabledError(feature);
  }
  if (!entry.config.apiKey) {
    throw new AiConfigurationError(`AI provider "${provider}" has no API key configured.`);
  }

  const budgetCap = entry.config.budgetCapPerMonth;
  if (budgetCap !== undefined && entry.budgetSpentThisMonth >= budgetCap) {
    throw new AiBudgetExceededError(entry.budgetSpentThisMonth, budgetCap);
  }

  const requestId = randomUUID();
  const start = Date.now();

  try {
    const outcome = await fn();
    const latencyMs = Date.now() - start;
    const tokensUsed = Math.max(0, Math.trunc(outcome.tokensUsed ?? 0));
    const tokensCost =
      outcome.tokensCost ?? tokensUsed * (entry.config.costPerToken ?? 0);
    const metadata: AiCallMetadata = {
      feature,
      provider,
      model: outcome.model ?? entry.config.model,
      tokensUsed,
      tokensCost,
      latencyMs,
      timestamp: new Date().toISOString(),
      requestId,
    };

    providerRegistry.incrementCalls(provider, tokensCost);
    entry.lastCallMetadata = metadata;
    aiUsageLedger.record(metadata, true);

    return { data: outcome.data, metadata };
  } catch (err) {
    // A failed call costs no tokens on our side, but it is still a call for
    // operational counting — and the failure is what an operator needs to see.
    providerRegistry.incrementCalls(provider, 0);
    entry.lastCallMetadata = {
      feature,
      provider,
      model: entry.config.model,
      tokensUsed: 0,
      tokensCost: 0,
      latencyMs: Date.now() - start,
      timestamp: new Date().toISOString(),
      requestId,
    };
    aiUsageLedger.record(entry.lastCallMetadata, false);
    throw err;
  }
}
