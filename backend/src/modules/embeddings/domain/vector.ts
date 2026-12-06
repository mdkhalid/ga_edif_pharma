// Phase 5: vector maths for semantic search.
//
// Pure and dependency-free so the ranking rule can be tested without a database
// or a provider. Cosine similarity is used rather than Euclidean distance
// because embedding models are trained for direction: the same product described
// in a longer sentence should stay close even though its vector is longer.

/**
 * Cosine similarity in `[-1, 1]`.
 *
 * Returns `0` for an empty vector, a zero-length vector, or a dimension
 * mismatch. Those are "not comparable", not an error: a stale embedding from a
 * previous model must not make a search request fail.
 */
export function cosineSimilarity(
  a: readonly number[],
  b: readonly number[],
): number {
  if (a.length === 0 || b.length === 0 || a.length !== b.length) return 0;

  let dot = 0;
  let normA = 0;
  let normB = 0;

  for (let index = 0; index < a.length; index += 1) {
    const left = a[index] as number;
    const right = b[index] as number;
    dot += left * right;
    normA += left * left;
    normB += right * right;
  }

  if (normA === 0 || normB === 0) return 0;

  const similarity = dot / (Math.sqrt(normA) * Math.sqrt(normB));
  // Floating-point error can push a result a hair outside the range.
  return Math.max(-1, Math.min(1, similarity));
}

/** Rounds a similarity score to four decimals, the precision shown in the UI. */
export function roundScore(score: number): number {
  return Math.round(score * 10_000) / 10_000;
}

/** True when a vector has at least one finite component and no bad values. */
export function isUsableVector(vector: readonly number[]): boolean {
  return vector.length > 0 && vector.every((value) => Number.isFinite(value));
}
