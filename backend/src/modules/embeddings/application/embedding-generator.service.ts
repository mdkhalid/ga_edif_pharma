// Phase 5: embedding generation.
//
// This is the only place that turns text into vectors. It resolves the
// configured provider through `AiRuntimeService`, calls it through
// `callAiProvider` so the call is metered and budget-gated, and reports token
// usage back to the caller for the reindex response.
//
// The chat model and the embedding model are different settings. `resolve()`
// returns the chat model because that is what most features use; this service
// overrides it with `AI_EMBEDDING_MODEL` (or the admin-configured model when that
// setting is added), so a provider's chat and embedding choices cannot drift.

import { Injectable } from '@nestjs/common';

import {
  AiConfigurationError,
  AiInvalidResponseError,
  estimateCostPerTokenPaisa,
} from '../../../infra/ai-providers';
import { AppConfigService } from '../../../config/app-config.service';
import { AiRuntimeService, callAiProvider } from '../../ai';
import { isUsableVector } from '../domain/vector';

export interface EmbeddingBatch {
  readonly vectors: readonly (readonly number[])[];
  readonly model: string;
  readonly provider: string;
  readonly tokensUsed: number;
  readonly tokensCost: number;
  readonly latencyMs: number;
}

@Injectable()
export class EmbeddingGeneratorService {
  constructor(
    private readonly ai: AiRuntimeService,
    private readonly appConfig: AppConfigService,
  ) {}

  /** The model new embeddings will be written under. */
  get model(): string {
    return this.appConfig.ai.embeddingModel;
  }

  /**
   * Embeds a batch of texts.
   *
   * Throws the provider's typed error unchanged; the caller decides whether the
   * feature can degrade (search does) or must fail (reindex does, because there
   * is nothing to search until the index exists).
   */
  async embed(
    inputs: readonly string[],
    feature: 'semantic_search' = 'semantic_search',
  ): Promise<EmbeddingBatch> {
    if (inputs.length === 0) {
      return {
        vectors: [],
        model: this.model,
        provider: '',
        tokensUsed: 0,
        tokensCost: 0,
        latencyMs: 0,
      };
    }

    const resolved = await this.ai.resolve(feature, 'embedding');
    const model = this.model;
    const costPerToken = estimateCostPerTokenPaisa(model);

    const call = await callAiProvider(resolved.config.key, feature, async () => {
      const embed = resolved.provider.embed;
      if (embed === undefined) {
        throw new AiConfigurationError(
          `AI provider "${resolved.config.key}" does not implement embeddings.`,
        );
      }

      const response = await embed(inputs, { ...resolved.config, model });

      if (response.vectors.length !== inputs.length) {
        throw new AiInvalidResponseError(
          resolved.config.key,
          `expected ${inputs.length} embeddings, received ${response.vectors.length}`,
        );
      }
      if (!response.vectors.every((vector) => isUsableVector(vector))) {
        throw new AiInvalidResponseError(
          resolved.config.key,
          'one or more embeddings were empty or contained a non-finite value',
        );
      }

      return {
        data: response.vectors,
        tokensUsed: response.promptTokens,
        // Embedding pricing is per input token and much lower than chat. Using
        // the registry's chat rate here would overstate spend by orders of
        // magnitude and trip the budget cap far too early.
        tokensCost: response.promptTokens * costPerToken,
        model: response.model,
      };
    });

    return {
      vectors: call.data,
      model: call.metadata.model,
      provider: call.metadata.provider,
      tokensUsed: call.metadata.tokensUsed,
      tokensCost: call.metadata.tokensCost,
      latencyMs: call.metadata.latencyMs,
    };
  }
}
