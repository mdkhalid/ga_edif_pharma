import { cosineSimilarity, isUsableVector, roundScore } from '../../src/modules/embeddings';

describe('cosine similarity', () => {
  it('returns 1 for identical vectors', () => {
    expect(cosineSimilarity([1, 2, 3], [1, 2, 3])).toBeCloseTo(1, 12);
  });

  it('returns 0 for orthogonal vectors', () => {
    expect(cosineSimilarity([1, 0], [0, 1])).toBe(0);
  });

  it('returns -1 for opposite vectors', () => {
    expect(cosineSimilarity([1, 2], [-1, -2])).toBeCloseTo(-1, 12);
  });

  it('compares direction, not magnitude', () => {
    expect(cosineSimilarity([1, 1], [10, 10])).toBeCloseTo(1, 12);
  });

  it('returns 0 for a dimension mismatch instead of throwing', () => {
    // A stale embedding from a previous model must not fail a search.
    expect(cosineSimilarity([1, 2, 3], [1, 2])).toBe(0);
  });

  it('returns 0 for empty or zero vectors', () => {
    expect(cosineSimilarity([], [])).toBe(0);
    expect(cosineSimilarity([0, 0], [1, 1])).toBe(0);
    expect(cosineSimilarity([1, 1], [0, 0])).toBe(0);
  });

  it('rounds scores to four decimals', () => {
    expect(roundScore(0.123456)).toBe(0.1235);
    expect(roundScore(1)).toBe(1);
  });

  it('rejects empty vectors and non-finite components', () => {
    expect(isUsableVector([])).toBe(false);
    expect(isUsableVector([1, Number.NaN])).toBe(false);
    expect(isUsableVector([1, Number.POSITIVE_INFINITY])).toBe(false);
    expect(isUsableVector([0, 0])).toBe(true);
  });
});
