// Phase 5: AI runtime — the bridge between platform settings, the provider
// registry, and a concrete provider adapter.
//
// Settings are read from `AiSettingsService` (30-second cache), not from the
// environment, so an admin's provider switch is live without a restart. The
// runtime is the only place that knows how a provider key maps to an adapter;
// feature services ask it to resolve a capability and call through
// `callAiProvider`, which meters the call.

import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';

import {
  AiConfigurationError,
  AiDisabledError,
  createAiProvider,
  estimateCostPerTokenPaisa,
  monthlyBudgetToPaisa,
  type AiCapability,
  type AiProvider as AiProviderClient,
  type AiProviderConfig as AiProviderClientConfig,
} from '../../infra/ai-providers';
import { providerRegistry, type AiFeature } from './ai.types';
import type { AiFeatureFlags, AiRuntimeSettings } from './ai-settings.service';
import { AiSettingsService } from './ai-settings.service';

/** A provider adapter paired with the per-call configuration to use. */
export interface ResolvedAiProvider {
  readonly provider: AiProviderClient;
  readonly config: AiProviderClientConfig;
}

/**
 * Feature names map to the configurable flags.
 *
 * Kept as an explicit table rather than string manipulation: a typo in a flag
 * name would otherwise silently disable a feature.
 */
const FEATURE_FLAGS: ReadonlyArray<readonly [AiFeature, keyof AiFeatureFlags]> = [
  ['prescription_ocr', 'prescriptionOcr'],
  ['semantic_search', 'semanticSearch'],
  ['demand_forecasting', 'demandForecast'],
  ['description_enrichment', 'descriptionEnrich'],
];

@Injectable()
export class AiRuntimeService implements OnModuleInit {
  private readonly logger = new Logger(AiRuntimeService.name);
  private readonly clients = new Map<string, AiProviderClient>();

  constructor(private readonly settings: AiSettingsService) {}

  async onModuleInit(): Promise<void> {
    const current = await this.settings.getRuntimeSettings();
    this.apply(current);
    this.logger.log(
      `AI provider "${current.defaultProvider}" registered ` +
        `(enabled=${current.enabled}, model=${current.defaultModel}, ` +
        `features=[${enabledFeatures(current.features).join(', ')}])`,
    );
  }

  /**
   * Resolve the provider + configuration for one feature/capability pair.
   *
   * Every guard is ordered so the caller gets the most actionable error:
   * feature off before key missing before capability unsupported.
   */
  async resolve(feature: AiFeature, capability: AiCapability): Promise<ResolvedAiProvider> {
    const current = await this.settings.getRuntimeSettings();
    this.apply(current);

    if (!current.enabled) {
      throw new AiDisabledError();
    }
    if (!enabledFeatures(current.features).includes(feature)) {
      throw new AiConfigurationError(
        `AI feature "${feature}" is disabled. Enable it in admin settings.`,
      );
    }

    const entry = providerRegistry.getEntry(current.defaultProvider);
    if (!entry) {
      throw new AiConfigurationError(`AI provider "${current.defaultProvider}" is not registered.`);
    }
    if (!entry.enabled) {
      throw new AiDisabledError(current.defaultProvider);
    }
    if (entry.config.apiKey.length === 0) {
      throw new AiConfigurationError(
        `AI provider "${current.defaultProvider}" has no API key configured.`,
      );
    }

    const provider = this.getClient(current.defaultProvider);
    if (!provider.capabilities.has(capability)) {
      throw new AiConfigurationError(
        `AI provider "${current.defaultProvider}" does not support "${capability}".`,
      );
    }

    return {
      provider,
      config: {
        key: current.defaultProvider,
        model: entry.config.model,
        apiKey: entry.config.apiKey,
        baseUrl: entry.config.endpoint,
        timeoutMs: current.timeoutMs,
        maxRetries: current.maxRetries,
      },
    };
  }

  /** Build (and cache) the adapter for a provider key. */
  getClient(provider: string): AiProviderClient {
    const cached = this.clients.get(provider);
    if (cached) return cached;

    const client = createAiProvider(provider);
    this.clients.set(provider, client);
    return client;
  }

  /**
   * Mirror the current settings into the registry.
   *
   * `configure` (not `register`) preserves the session's call count and spend,
   * and `resolve` calls this every time so a change picked up by the settings
   * cache takes effect on the very next call.
   */
  private apply(current: AiRuntimeSettings): void {
    providerRegistry.configure(
      current.defaultProvider,
      {
        provider: current.defaultProvider,
        apiKey: current.apiKey,
        endpoint: current.baseUrl,
        model: current.defaultModel,
        maxTokens: 1_024,
        temperature: 0.1,
        costPerToken: estimateCostPerTokenPaisa(current.defaultModel),
        budgetCapPerMonth:
          current.monthlyBudgetUsd > 0 ? monthlyBudgetToPaisa(current.monthlyBudgetUsd) : undefined,
        features: enabledFeatures(current.features),
      },
      current.enabled,
    );
  }
}

function enabledFeatures(flags: AiFeatureFlags): AiFeature[] {
  return FEATURE_FLAGS.filter(([, flag]) => flags[flag]).map(([feature]) => feature);
}
