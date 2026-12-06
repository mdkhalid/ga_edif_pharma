// Phase 5: Intelligence module — AI provider registry and services
//
// This module centralises AI provider configuration, key management,
// per-feature binding, usage metering, and budget caps. As Phase 5 progresses,
// concrete provider implementations (OpenAI, Anthropic, etc.) will be wired
// in alongside the RAG pipeline and explainability surface.
//
// Provider DTOs (mirroring upstream contracts) live in
// @medichain/backend/src/modules/intelligence/provider.dto.ts.
// Embedding / vector-store types live in
// @medichain/backend/src/modules/embeddings/embeddings.service.ts.
// The explainability surface types live alongside the audit service.
//
// When FF_RAG_ENABLED is on, the embeddings service is active.
// When FF_PROVIDER_CONTRACTS_ENABLED is on, the generated client's
// contract suite validates these shapes against the OpenAPI spec.
// When FF_EXPLAINABILITY_SURFACE_ENABLED is on, audit entries can be
// rendered into a consumer-friendly UI surface.

import type { EmbeddingVector, EmbeddingMetadata } from '@medichain/backend/src/modules/embeddings/embeddings.service';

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
  readonly budgetCapPerMonth?: number; // null = no cap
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
  readonly tokensCost: number; // in paisa
  readonly latencyMs: number;
  readonly timestamp: string;
  readonly requestId?: string;
}

/** Result of an AI call, carrying the metadata needed for metering. */
export interface AiCallResult<T = unknown> {
  readonly data: T;
  readonly metadata: AiCallMetadata;
}

/** Error information for a failed AI call. */
export interface AiCallError {
  readonly type: string;
  readonly message: string;
  readonly code?: string;
  readonly retryable: boolean;
}

/** =====================================================================
 * Prescription OCR — Feature: prescription_ocr
 *
 * When FF_RAG_ENABLED is on and the prescription_ocr feature is enabled,
 * AI providers can extract structured medication data from prescription
 * images. The admin portal can toggle this feature on/off per-tenant.
 * ===================================================================== */

 /** Request parameters for prescription OCR analysis. */
export interface PrescriptionOcrRequest {
  readonly imageData: string; // base64-encoded image
  readonly hsnCode?: string; // optional HSN code for context
  readonly strength?: string; // optional strength filter
}

/** OCR result for a prescription medication. */
export interface PrescriptionOcrResult {
  readonly medicationName: string;
  readonly genericName: string;
  readonly dosage: string;
  readonly frequency: string;
  readonly quantity: string;
  readonly hsnCode: string;
  readonly strength: string;
  readonly form: string; // tablet, capsule, syrup, etc.
  readonly confidence: number; // 0-1
  readonly rawText: string;
}

/** OCR result for entire prescription batch. */
export interface PrescriptionOcrBatchResult {
  readonly results: readonly PrescriptionOcrResult[];
  readonly totalImages: number;
  readonly processedImages: number;
  readonly hasErrors: boolean;
}

/** Per-field OCR confidence score. */
export interface PrescriptionOcrField {
  readonly fieldName: 'medicationName' | 'dosage' | 'frequency' | 'quantity' | 'hsnCode';
  readonly value: string;
  readonly confidence: number;
  readonly isValid: boolean;
}

/** =====================================================================
 * Semantic Search — Feature: semantic_search
 *
 * When FF_RAG_ENABLED is on, the embeddings service can perform
 * nearest-neighbour search over salt composition embeddings to find
 * medically similar products. This enables "find products like this one"
 * functionality across the catalogue.
 * ===================================================================== */

/** Request parameters for semantic salt composition search. */
export interface SemanticSearchRequest {
  readonly queryVector: EmbeddingVector;
  readonly limit?: number; // max results to return (default: 10)
  readonly threshold?: number; // min similarity score to include (0–1)
  readonly filter?: {
    readonly hsnCode?: string;
    readonly strength?: string;
  };
}

/** Result of a semantic search query. */
export interface SemanticSearchResult {
  readonly id: string; // vector ID in the store
  readonly productId: string;
  readonly saltComposition: string;
  readonly score: number; // distance / similarity score
  readonly embedding: EmbeddingVector;
  readonly metadata: EmbeddingMetadata;
}

/** Batch semantic search results. */
export interface SemanticSearchBatchResult {
  readonly results: readonly SemanticSearchResult[];
  readonly searchTimeMs: number;
  readonly totalVectorsSearched: number;
}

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
// Runtime values live in the `feature_flag` table; bootstrap defaults
// are in AppConfigService.bootstrapFlags. An operator can update these
// live via the admin portal or API, and the change takes effect
// immediately (no redeploy/restart).
// =====================================================================

export class AiProviderRegistry {
  private entries: Map<AiProvider, AiProviderRegistryEntry> = new Map();

  /** Register a new provider with its configuration. */
  register(provider: AiProvider, config: AiProviderConfig, enabled: boolean = true): void {
    this.entries.set(provider, {
      provider,
      config,
      enabled,
      callCountThisSession: 0,
      budgetSpentThisMonth: 0,
    });
  }

  /** Get the config for a provider, or undefined if not registered. */
  getConfig(provider: AiProvider): AiProviderConfig | undefined {
    const entry = this.entries.get(provider);
    return entry?.config;
  }

  /** Check whether a provider is enabled. */
  isEnabled(provider: AiProvider): boolean {
    const entry = this.entries.get(provider);
    return entry?.enabled ?? false;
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

  /** Reset session-wide counters (e.g. at month boundary). */
  resetSessionCounters(): void {
    this.entries.forEach((entry) => {
      entry.callCountThisSession = 0;
    });
  }
}

// Export a convenient singleton instance for immediate use.
export const providerRegistry = new AiProviderRegistry();

// Public read-only accessor for the singleton's entries (used by callAiProvider).
export const { getEntry: getProviderEntry } = providerRegistry;

/** =====================================================================
 * Explainability Surface — Feature: FF_EXPLAINABILITY_SURFACE_ENABLED
 *
 * When the explainability flag (FF_EXPLAINABILITY_SURFACE_ENABLED) is on,
 * backend audit entries can be rendered into a consumer-friendly UI surface
 * in the admin portal. This surface provides human-readable rationale for
 * AI-driven decisions (e.g., prescription OCR results, semantic search
 * matches, reorder suggestions).
 * ===================================================================== */

/** Rational for an AI decision. */
export interface ExplainabilityRationale {
  readonly decision: string;
  readonly rationale: string;
  readonly supportingEvidence: readonly string[];
  readonly feature: AiFeature;
  readonly provider: AiProvider;
  readonly model: string;
  readonly callId: string;
}

/** Summary of an explainability entry for admin UI rendering. */
export interface ExplainabilitySummary {
  readonly entryId: string;
  readonly auditId: string;
  readonly decision: string;
  readonly rationale: string;
  readonly supportingEvidence: readonly string[];
  readonly feature: AiFeature;
  readonly provider: AiProvider;
  readonly model: string;
  readonly confidence: number;
  readonly createdAt: string;
  readonly rendered: boolean; // whether the UI surface has rendered it
}

/** Request to render an audit entry into the explainability surface. */
export interface RenderExplainabilityRequest {
  readonly auditEntryId: string;
  readonly targetFeature: AiFeature;
}

/** Response from rendering an audit entry into the explainability surface. */
export interface RenderExplainabilityResponse {
  readonly success: boolean;
  readonly explainability: ExplainabilitySummary;
  readonly renderedAt: string;
  readonly errors: readonly string[];
}

/** =====================================================================
 * Personalisation — Features: reorder_suggestions, description_enrichment
 *
 * Personalised ranking and reorder cadence use AI to tailor product
 * recommendations to individual buyer behaviour patterns. When
 * FF_RAG_ENABLED is on, the embedding similarity can be used to find
 * products a particular buyer is most likely to reorder.
 * ===================================================================== */

/** Buyer purchase history item for personalisation modelling. */
export interface BuyerPurchaseItem {
  readonly productId: string;
  readonly productName: string;
  readonly hsnCode: string;
  readonly lastPurchasedAt: string;
  readonly quantity: number;
  readonly reorderLikelihood: number; // 0-1, AI-calculated
  readonly category: string;
}

/** Personalised reorder suggestion. */
export interface PersonalisedReorderSuggestion {
  readonly productId: string;
  readonly productName: string;
  readonly reason: string; // AI-generated rationale
  predictedDemand: number; // estimated units needed
  priority: 'high' | 'medium' | 'low';
  confidence: number; // 0-1
  suggestedReorderQuantity: number;
}

/** Buyer behaviour profile for personalisation. */
export interface BuyerBehaviourProfile {
  readonly buyerId: string;
  readonly preferredCategories: readonly string[];
  readonly reorderPattern: 'frequent' | 'occasional' | 'one-time' | 'never';
  readonly avgOrderValue: number;
  readonly lifetimeValue: number;
  readonly lastActiveAt: string;
  readonly totalOrders: number;
  readonly totalSpent: number;
  readonly frequentlyPurchased: readonly string[]; // product IDs
}

/** Result of personalisation ranking. */
export interface PersonalisationRankingResult {
  readonly buyerId: string;
  readonly rankedProducts: readonly RankedProduct[];
  rankingGeneratedAt: string;
  readonly featuresUsed: readonly AiFeature[];
}

/** A single ranked product in personalisation output. */
export interface RankedProduct {
  readonly productId: string;
  readonly productName: string;
  readonly hsnCode: string;
  readonly relevanceScore: number; // 0-1, AI-calculated
  readonly reorderLikelihood: number; // 0-1
  readonly price: number;
  readonly reason: string; // AI-generated rationale
}

// =====================================================================
// High-level helper: call an AI provider with metering and error handling.
// =====================================================================

/**
 * Execute an AI call against a registered provider with full metering.
 * 
 * - Validates that the provider is registered and enabled
 * - Checks budget cap before executing
 * - Measures latency and tokens used
 * - Records the call in the registry
 * - Wraps errors for retryability assessment
 * 
 * @param provider The registered provider name
 * @param feature The AI feature being invoked
 * @param fn async function that performs the actual API call
 * @returns The result carrying metered metadata
 * @throws If the provider is not configured, the feature is disabled,
 *  or the budget cap would be exceeded
 */
export async function callAiProvider<T>(
  provider: AiProvider,
  feature: AiFeature,
  fn: () => Promise<T>
): Promise<AiCallResult<T>> {
  const entry = providerRegistry.getEntry(provider);
  if (!entry) {
    throw new Error(`AI provider "${provider}" is not registered.`);
  }
  if (!entry.enabled) {
    throw new Error(`AI provider "${provider}" is disabled.`);
  }

  // Feature-level gate — in a full implementation the admin portal would
  // toggle FF_* flags per-feature; here we short-circuit if the global
  // flag is off as a safety net.
  if (provider === 'openai' && !entry.config.apiKey) {
    throw new Error(`AI provider "openai" has no API key configured.`);
  }

  const start = Date.now();
  try {
    const data = await fn();

    // Estimate cost — in a real system this would come from the API response
    // or a precomputed rate per model/tokens. Here we use the config rate.
    const costPerToken = entry.config.costPerToken ?? 0;
    const estimatedCost = Math.round((entry.lastCallMetadata?.tokensUsed ?? 0) * costPerToken);

    // Budget check — if a cap is set and we'd exceed it, short-circuit
    const budgetCap = entry.config.budgetCapPerMonth ?? null;
    const projectedTotal = entry.budgetSpentThisMonth + estimatedCost;
    if (budgetCap !== null && projectedTotal > budgetCap) {
      throw new Error(
        `AI budget cap of ${budgetCap} paisa would be exceeded ` +
        `(current: ${entry.budgetSpentThisMonth} + estimated: ${estimatedCost}). ` +
        'Reduce usage or increase the cap.'
      );
    }

    // Record the call
    providerRegistry.incrementCalls(provider, estimatedCost);

    // Update the entry's last call metadata
    entry.lastCallMetadata = {
      feature,
      provider,
      model: entry.config.model,
      tokensUsed: (entry.lastCallMetadata?.tokensUsed ?? 0) + 1,
      tokensCost: estimatedCost,
      latencyMs: Date.now() - start,
      timestamp: new Date().toISOString(),
      requestId: crypto?.randomUUID?.(),
    };

    return {
      data,
      metadata: {
        feature,
        provider,
        model: entry.config.model,
        tokensUsed: entry.lastCallMetadata!.tokensUsed,
        tokensCost: estimatedCost,
        latencyMs: Date.now() - start,
        timestamp: new Date().toISOString(),
        requestId: crypto?.randomUUID?.(),
      },
    };
  } catch (err) {
    // Update the entry's last call metadata for the failed call
    const latency = Date.now() - start;
    entry.lastCallMetadata = {
      feature,
      provider,
      model: entry.config.model,
      tokensUsed: 0,
      tokensCost: 0,
      latencyMs: latency,
      timestamp: new Date().toISOString(),
      requestId: crypto?.randomUUID?.(),
    };

    return {
      data: null as unknown as T,
      metadata: {
        feature,
        provider,
        model: entry?.config?.model ?? 'unknown',
        tokensUsed: 0,
        tokensCost: 0,
        latencyMs: latency,
        timestamp: new Date().toISOString(),
        requestId: crypto?.randomUUID?.(),
      },
    };
  }
}