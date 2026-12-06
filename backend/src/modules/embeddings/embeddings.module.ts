import { Module } from '@nestjs/common';

import { AiModule } from '../ai';
import { EmbeddingGeneratorService } from './application/embedding-generator.service';
import { ProductEmbeddingStore } from './embeddings.service';

/**
 * Phase 5: Intelligence — embedding retrieval.
 *
 * Two providers, deliberately separate:
 *
 *   - `EmbeddingGeneratorService` resolves the configured AI provider and
 *     embeds text, through `callAiProvider` so every call is metered.
 *   - `ProductEmbeddingStore` owns the tenant-scoped rows and returns stored
 *     vectors; it never calls a provider.
 *
 * `search` consumes this module through its barrel. Keeping generation and
 * persistence apart means a reindex can be tested with a fake generator and a
 * search can be tested with a fake store.
 */
@Module({
  imports: [AiModule],
  providers: [EmbeddingGeneratorService, ProductEmbeddingStore],
  exports: [EmbeddingGeneratorService, ProductEmbeddingStore],
})
export class EmbeddingsModule {}
