import {
  MAX_EMBEDDING_TEXT_CHARS,
  buildProductEmbeddingText,
  embeddingContentHash,
} from '../../src/modules/embeddings';
import type { EmbeddableProduct } from '../../src/modules/embeddings';

const PRODUCT: EmbeddableProduct = {
  id: 'p1',
  name: 'Dolo 650mg Tablet',
  description: 'For fever and mild to moderate pain.',
  strength: '650mg',
  saltAliases: ['Paracetamol', 'Acetaminophen'],
  compositionNames: ['Paracetamol'],
  compositionKey: 'paracetamol',
};

describe('buildProductEmbeddingText', () => {
  it('includes every source that carries product meaning', () => {
    const text = buildProductEmbeddingText(PRODUCT);

    expect(text).toContain('Product: Dolo 650mg Tablet');
    expect(text).toContain('Strength: 650mg');
    expect(text).toContain('Composition: Paracetamol');
    expect(text).toContain('Also known as: Paracetamol, Acetaminophen');
    expect(text).toContain('For fever and mild to moderate pain.');
  });

  it('falls back to the composition key when names are absent', () => {
    const text = buildProductEmbeddingText({
      ...PRODUCT,
      compositionNames: [],
      compositionKey: 'paracetamol+cetirizine',
    });

    expect(text).toContain('Composition: paracetamol+cetirizine');
  });

  it('omits empty optional sections', () => {
    const text = buildProductEmbeddingText({
      ...PRODUCT,
      description: null,
      strength: null,
      saltAliases: [],
      compositionNames: [],
      compositionKey: null,
    });

    expect(text).toBe('Product: Dolo 650mg Tablet');
  });

  it('truncates long descriptions at the embedding limit', () => {
    const text = buildProductEmbeddingText({
      ...PRODUCT,
      description: 'x'.repeat(MAX_EMBEDDING_TEXT_CHARS * 2),
    });

    expect(text.length).toBe(MAX_EMBEDDING_TEXT_CHARS);
  });

  it('ignores whitespace-only optional values', () => {
    const text = buildProductEmbeddingText({
      ...PRODUCT,
      description: '   ',
      strength: '  ',
      saltAliases: ['  '],
    });

    expect(text).not.toContain('Strength:');
    expect(text).not.toContain('Also known as:');
  });
});

describe('embeddingContentHash', () => {
  it('is stable for the same text', () => {
    expect(embeddingContentHash('same text')).toBe(embeddingContentHash('same text'));
  });

  it('changes when the embedded text changes', () => {
    expect(embeddingContentHash('one')).not.toBe(embeddingContentHash('two'));
  });
});
