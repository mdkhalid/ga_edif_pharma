import { Module } from '@nestjs/common';

import { AuditModule } from '../audit';
import { EmbeddingsModule } from '../embeddings';
import { SaltEngineModule } from '../salt-engine';
import { SemanticSearchService } from './application/semantic-search.service';
import { SearchController } from './api/search.controller';

/**
 * Search bounded context: HTTP plus the semantic retrieval orchestration.
 *
 * Matching lives in `salt-engine`; embedding generation and storage live in
 * `embeddings`. This module composes them and owns the fallback policy — the one
 * place that decides a search keeps working when the AI path does not.
 */
@Module({
  imports: [SaltEngineModule, EmbeddingsModule, AuditModule],
  controllers: [SearchController],
  providers: [SemanticSearchService],
  exports: [SemanticSearchService],
})
export class SearchModule {}
