// Phase 5: AI runtime — the bridge between platform configuration, the
// provider registry, and a concrete provider adapter.
//
// The runtime is the only place that knows how a provider key maps to an
// adapter. Feature services ask it to resolve a capability and then call the
// provider through `callAiProvider`, which is what meters the call.

import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';

import { AppConfigService } from '../../config/app-config.service';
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

/** A provider adapter paired with the per-call configuration to use. */
export interface ResolvedAiProvider {
  readonly provider: AiProviderClient;
  readonly config: AiProviderClientConfig;
}

/**
 * Feature names map to the bootstrap flags an operator controls.
 *
 * Kept as an explicit table rather than string manipulation: a typo in a flag
 * name would otherwise silently disable a feature.
 */
const FEATURE_FLAGS: ReadonlyArray<
  readonly [AiFeature, keyof AppConfigService['ai']['features']]
> = [
  ['prescription_ocr', 'prescriptionOcr'],
  ['semantic_search', 'semanticSearch'],
  ['demand_forecasting', 'demandForecast'],
  ['description_enrichment', 'descriptionEnrich'],
];

@Injectable()
export class AiRuntimeService implements OnModuleInit {
  private readonly logger = new Logger(AiRuntimeService.name);
  private readonly clients = new Map<string, AiProviderClient>();

  constructor(private readonly appConfig: AppConfigService) {}

  onModuleInit(): void {
    this.ensureRegistered();
    const ai = this.appConfig.ai;
    const features = this.enabledFeatures();
    this.logger.log(
      `AI provider "${ai.defaultProvider}" registered ` +
        `(enabled=${ai.enabled}, model=${ai.defaultModel}, ` +
        `features=[${features.join(', ')}])`,
    );
  }

  /**
   * Resolve the provider + configuration for one feature/capability pair.
   *
   * Every guard is ordered so the caller gets the most actionable error:
   * feature off before key missing before capability unsupported.
   */
  resolve(feature: AiFeature, capability: AiCapability): ResolvedAiProvider {
    this.ensureRegistered();

    const ai = this.appConfig.ai;
    if (!ai.enabled) {
      throw new AiDisabledError();
    }
    if (!this.enabledFeatures().includes(feature)) {
      throw new AiConfigurationError(
        `AI feature "${feature}" is disabled. Enable its bootstrap flag or bind it in admin settings.`,
      );
    }

    const entry = providerRegistry.getEntry(ai.defaultProvider);
    if (!entry) {
      throw new AiConfigurationError(`AI provider "${ai.defaultProvider}" is not registered.`);
    }
    if (!entry.enabled) {
      throw new AiDisabledError(ai.defaultProvider);
    }

    const provider = this.getClient(ai.defaultProvider);
    if (!provider.capabilities.has(capability)) {
      throw new AiConfigurationError(
        `AI provider "${ai.defaultProvider}" does not support "${capability}".`,
      );
    }

    return {
      provider,
      config: {
        key: ai.defaultProvider,
        model: entry.config.model,
        // Read the key from the registry, not from bootstrap config: key
        // rotation writes to the registry and must be live on the next call.
        apiKey: entry.config.apiKey,
        baseUrl: entry.config.endpoint,
        timeoutMs: ai.timeoutMs,
        maxRetries: ai.maxRetries,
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
   * Register the bootstrap provider if the registry is empty.
   *
   * Idempotent so tests and late-injected services can call `resolve` without
   * depending on lifecycle ordering.
   */
  private ensureRegistered(): void {
    const ai = this.appConfig.ai;
    if (providerRegistry.getEntry(ai.defaultProvider) !== undefined) {
      return;
    }

    const features = this.enabledFeatures();
    providerRegistry.register(
      ai.defaultProvider,
      {
        provider: ai.defaultProvider,
        apiKey: ai.apiKey,
        endpoint: ai.baseUrl.length > 0 ? ai.baseUrl : undefined,
        model: ai.defaultModel,
        maxTokens: 1_024,
        temperature: 0.1,
        costPerToken: estimateCostPerTokenPaisa(ai.defaultModel),
        budgetCapPerMonth:
          ai.monthlyBudgetUsd > 0 ? monthlyBudgetToPaisa(ai.monthlyBudgetUsd) : undefined,
        features,
      },
      ai.enabled,
    );
  }

  private enabledFeatures(): AiFeature[] {
    const flags = this.appConfig.ai.features;
    return FEATURE_FLAGS.filter(([, flag]) => flags[flag]).map(([feature]) => feature);
  }
}
