/**
 * Phase 5: admin AI configuration and runtime usage.
 *
 * These are the wire shapes for `/admin/ai/*`. Provider keys are deliberately
 * absent: the API accepts a key, encrypts it at rest, and returns a fingerprint
 * so an operator can answer "did the key change?" without ever reading it back.
 */

/** The four feature switches an operator can flip without a redeploy. */
export interface AiFeatureFlags {
  readonly prescriptionOcr: boolean;
  readonly semanticSearch: boolean;
  readonly demandForecast: boolean;
  readonly descriptionEnrich: boolean;
}

export interface AiProviderKeySummary {
  readonly provider: string;
  readonly isDefault: boolean;
  readonly hasKey: boolean;
  /** First 12 hex characters of a SHA-256 digest of the key, never the key. */
  readonly keyFingerprint: string | null;
  readonly baseUrl: string | null;
}

/** Current configuration, with secrets replaced by their fingerprint. */
export interface AiConfigSummary {
  readonly enabled: boolean;
  readonly defaultProvider: string;
  readonly defaultModel: string;
  readonly timeoutMs: number;
  readonly maxRetries: number;
  readonly monthlyBudgetUsd: number;
  readonly features: AiFeatureFlags;
  readonly providers: readonly AiProviderKeySummary[];
}

/** A provider plus the capabilities and session counters the registry knows. */
export interface AiProviderStatusSummary extends AiProviderKeySummary {
  readonly registered: boolean;
  readonly enabled: boolean;
  readonly capabilities: readonly string[];
  readonly model: string | null;
  readonly callsThisSession: number;
  /** Fractional paisa, estimated from the registry's per-token rate. */
  readonly spendThisSession: number;
  /** ISO 8601. */
  readonly lastCallAt: string | null;
}

/** Per-feature metering. Process-local: resets on restart, not replica-shared. */
export interface AiFeatureUsageSummary {
  readonly feature: string;
  readonly calls: number;
  readonly failures: number;
  readonly tokensUsed: number;
  /** Fractional paisa. */
  readonly tokensCost: number;
  readonly averageLatencyMs: number;
  /** ISO 8601. */
  readonly lastCalledAt: string | null;
}

export interface AiProviderUsageSummary {
  readonly provider: string;
  readonly model: string;
  readonly callsThisSession: number;
  readonly spendThisSession: number;
  /** ISO 8601. */
  readonly lastCallAt: string | null;
}

export interface AiUsageSummary {
  readonly byFeature: readonly AiFeatureUsageSummary[];
  readonly providers: readonly AiProviderUsageSummary[];
}

/** Only present fields are changed — the endpoint is a partial update. */
export interface UpdateAiConfigRequest {
  readonly enabled?: boolean;
  readonly defaultProvider?: string;
  readonly defaultModel?: string;
  readonly timeoutMs?: number;
  readonly maxRetries?: number;
  readonly monthlyBudgetUsd?: number;
  readonly features?: Partial<AiFeatureFlags>;
}

/** Write-only. The key is never returned by any endpoint. */
export interface SetProviderKeyRequest {
  readonly apiKey: string;
  /** Optional OpenAI-compatible endpoint for this provider. */
  readonly baseUrl?: string;
}
