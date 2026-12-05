// Phase 5: Intelligence — Embeddings module
//
// Exports the types used by the RAG pipeline when FF_RAG_ENABLED is toggled on.
// The concrete service implementation is provided via the environment
// (VECTOR_STORE_DRIVE) and registered in the app config at startup.

export { VectorDrive, EmbeddingConfig, EmbeddingMatch, UpsertEmbedding, DeleteEmbedding, QueryEmbeddings } from './embeddings.service';

export type { EmbeddingVector, EmbeddingMetadata } from './embeddings.service';
