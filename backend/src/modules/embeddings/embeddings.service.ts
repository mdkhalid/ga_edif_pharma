// Phase 5: Intelligence — Embeddings service stub
//
// This service will eventually wrap a vector-store client (Qdrant, Pinecone,
// Weaviate, etc.) and expose methods for:
//   - Upserting embeddings (product salt compositions, notes, descriptions)
//   - Querying nearest-neighbour salt compositions
//   - Deleting embeddings on product/note removal
//
// The concrete implementation is selected at runtime by the
// FF_RAG_ENABLED flag and the VECTOR_STORE_DRIVE env variable (qdrant|
// pinecone| weaviate). Until the flag is on, this stub returns empty
// results and is safe to import without runtime dependencies.

export type VectorDrive = 'qdrant' | 'pinecone' | 'weaviate' | 'none';

export interface EmbeddingConfig {
  readonly vectorDrive: VectorDrive;
  readonly collection: string; // e.g. 'salt_compositions'
  readonly dimension: number;  // e.g. 768 for miniLM-L6
  readonly host: string;       // e.g. http://localhost:6333 (qdrant)
  readonly apiKey?: string;    // for cloud providers
  readonly ssl?: boolean;
}

/** Embedding vector for a salt composition / product note. */
export type EmbeddingVector = readonly number[];

/** Metadata attached to a stored embedding. */
export interface EmbeddingMetadata {
  readonly productId: string;
  readonly saltComposition: string; // e.g. "cetirizine + paracetamol"
  readonly hsnCode?: string;
  readonly strength?: string;
  readonly createdAt: string;
}

/** Result of a nearest-neighbour query. */
export interface EmbeddingMatch {
  readonly id: string;          // vector ID in the store
  readonly score: number;       // distance / similarity score
  readonly embedding: EmbeddingVector;
  readonly metadata: EmbeddingMetadata;
}

/** Parameters for upserting an embedding. */
export interface UpsertEmbedding {
  readonly vector: EmbeddingVector;
  readonly metadata: EmbeddingMetadata;
  readonly id?: string; // if omitted, the service generates one
}

/** Parameters for deleting embeddings. */
export interface DeleteEmbedding {
  readonly id: string; // vector ID in the store
}

/** Query parameters for nearest-neighbour search. */
export interface QueryEmbeddings {
  readonly vector: EmbeddingVector;
  readonly limit?: number;    // max results to return (default: 10)
  readonly threshold?: number; // min similarity score to include (0–1)
  readonly filter?: {
    readonly hsnCode?: string;
    readonly strength?: string;
  };
}

export type { VectorDrive, EmbeddingConfig, EmbeddingMatch, UpsertEmbedding, DeleteEmbedding, QueryEmbeddings };
