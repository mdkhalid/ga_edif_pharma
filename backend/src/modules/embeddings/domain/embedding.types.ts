// Phase 5: Intelligence — embedding and retrieval types.
//
// Pure types only. The vector store implementation lives in
// `embeddings.service.ts`; the similarity maths lives in `domain/vector.ts`.
// Keeping these here (rather than in `modules/ai`) means a consumer that only
// needs the shapes does not pull in the AI runtime.

export type VectorDrive = 'qdrant' | 'pinecone' | 'weaviate' | 'none';

export interface EmbeddingConfig {
  readonly vectorDrive: VectorDrive;
  readonly collection: string; // e.g. 'salt_compositions'
  readonly dimension: number; // e.g. 768 for miniLM-L6
  readonly host: string; // e.g. http://localhost:6333 (qdrant)
  readonly apiKey?: string; // for cloud providers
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
  readonly id: string; // vector ID in the store
  readonly score: number; // distance / similarity score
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
  readonly limit?: number; // max results to return (default: 10)
  readonly threshold?: number; // min similarity score to include (0–1)
  readonly filter?: {
    readonly hsnCode?: string;
    readonly strength?: string;
  };
}

/**
 * A product embedding as stored in this deployment.
 *
 * `embedding` is a plain number array so the same shape works for the Postgres
 * store now and a vector-database driver later.
 */
export interface StoredProductEmbedding {
  readonly productId: string;
  readonly model: string;
  readonly dimension: number;
  readonly contentHash: string;
  readonly embedding: EmbeddingVector;
  readonly updatedAt: Date;
}

/** What a reindex needs to know about one product before embedding it. */
export interface EmbeddableProduct {
  readonly id: string;
  readonly name: string;
  readonly description: string | null;
  readonly strength: string | null;
  readonly saltAliases: readonly string[];
  readonly compositionNames: readonly string[];
  readonly compositionKey: string | null;
}

/** One product's similarity hit, before the product row is loaded. */
export interface ProductEmbeddingMatch {
  readonly productId: string;
  readonly score: number;
}

// ---------------------------------------------------------------------------
// RAG (Retrieval-Augmented Generation) shapes
// ---------------------------------------------------------------------------

/** Query parameters for RAG nearest-neighbour search. */
export interface RagQuery {
  readonly vector: EmbeddingVector;
  readonly limit?: number; // max results (default: 10)
  readonly threshold?: number; // min similarity score (0–1)
  readonly filter?: {
    readonly hsnCode?: string;
    readonly strength?: string;
  };
}

/** Result of a RAG query with product matching. */
export interface RagQueryResult {
  readonly id: string; // vector ID in the store
  readonly productId: string;
  readonly saltComposition: string;
  readonly hsnCode?: string;
  readonly strength?: string;
  readonly score: number; // similarity distance score
  readonly embedding: EmbeddingVector;
  readonly metadata: EmbeddingMetadata;
}

/** Batch RAG query results. */
export interface RagQueryBatchResult {
  readonly results: readonly RagQueryResult[];
  readonly searchTimeMs: number;
  readonly totalVectorsSearched: number;
  readonly avgScore: number;
}
