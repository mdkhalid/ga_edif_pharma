// Phase 5: Intelligence — embeddings module public barrel.
//
// Cross-module consumers import from here only. `search` uses this barrel to
// embed a query and to read stored product vectors; `ai` no longer needs it
// because the provider registry and RAG shapes are separate concerns.

export { EmbeddingsModule } from './embeddings.module';
export { ProductEmbeddingStore, type ProductEmbeddingUpsert } from './embeddings.service';
export {
  EmbeddingGeneratorService,
  type EmbeddingBatch,
} from './application/embedding-generator.service';
export {
  buildProductEmbeddingText,
  embeddingContentHash,
  MAX_EMBEDDING_TEXT_CHARS,
} from './domain/embedding-text';
export { cosineSimilarity, isUsableVector, roundScore } from './domain/vector';
export type {
  DeleteEmbedding,
  EmbeddableProduct,
  EmbeddingConfig,
  EmbeddingMatch,
  EmbeddingMetadata,
  EmbeddingVector,
  ProductEmbeddingMatch,
  QueryEmbeddings,
  RagQuery,
  RagQueryBatchResult,
  RagQueryResult,
  StoredProductEmbedding,
  UpsertEmbedding,
  VectorDrive,
} from './domain/embedding.types';
