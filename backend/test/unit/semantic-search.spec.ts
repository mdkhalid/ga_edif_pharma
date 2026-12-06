import type { ExtendedPrismaClient } from '../../src/database/prisma.service';
import {
  AiBudgetExceededError,
  AiConfigurationError,
  AiFeatureDisabledError,
} from '../../src/infra/ai-providers';
import { SemanticSearchService } from '../../src/modules/search';
import type { AuditService } from '../../src/modules/audit';
import type {
  EmbeddingGeneratorService,
  EmbeddableProduct,
  ProductEmbeddingStore,
  StoredProductEmbedding,
} from '../../src/modules/embeddings';
import type { SaltEngineService } from '../../src/modules/salt-engine';

/**
 * The promise semantic search makes is not "the best results" — it is "always
 * an answer". These tests pin the seam between those two claims: a healthy path
 * that ranks by cosine similarity, and a fallback path that degrades to the salt
 * engine with a machine-readable reason instead of surfacing an AI outage.
 */

type ProductRow = {
  id: string;
  name: string;
  schedule: string;
  price: string;
  description: string | null;
  strength: string | null;
  saltAliases: string[];
  compositionNames: string[];
  compositionKey: string | null;
  status?: string;
};

const PRODUCTS: ProductRow[] = [
  {
    id: 'p-fever',
    name: 'Dolo 650mg Tablet',
    schedule: 'OTC',
    price: '32.50',
    description: 'For fever and mild pain.',
    strength: '650mg',
    saltAliases: ['Paracetamol'],
    compositionNames: ['Paracetamol'],
    compositionKey: 'paracetamol',
    status: 'ACTIVE',
  },
  {
    id: 'p-cold',
    name: 'Cetirizine 10mg Tablet',
    schedule: 'OTC',
    price: '18.00',
    description: 'For allergy and runny nose.',
    strength: '10mg',
    saltAliases: ['Cetirizine'],
    compositionNames: ['Cetirizine'],
    compositionKey: 'cetirizine',
    status: 'ACTIVE',
  },
];

function storedRows(): StoredProductEmbedding[] {
  return [
    {
      productId: 'p-fever',
      model: 'text-embedding-3-small',
      dimension: 2,
      contentHash: 'hash-fever',
      embedding: [1, 0],
      updatedAt: new Date('2026-01-01T00:00:00Z'),
    },
    {
      productId: 'p-cold',
      model: 'text-embedding-3-small',
      dimension: 2,
      contentHash: 'hash-cold',
      embedding: [0, 1],
      updatedAt: new Date('2026-01-01T00:00:00Z'),
    },
  ];
}

interface HarnessOptions {
  readonly queryVector?: readonly number[];
  readonly stored?: readonly StoredProductEmbedding[];
  readonly embedError?: Error;
  readonly products?: readonly ProductRow[];
}

function makeHarness(options: HarnessOptions = {}) {
  const store = {
    listForModel: jest.fn(async () => options.stored ?? storedRows()),
    // Everything is stale unless a test says otherwise.
    indexState: jest.fn(async (_ids: readonly string[]) => new Map()),
    upsertMany: jest.fn(async () => undefined),
    countForModel: jest.fn(async () => 0),
    deleteForProductsNotIn: jest.fn(async () => 0),
  } as unknown as ProductEmbeddingStore;

  const generator = {
    model: 'text-embedding-3-small',
    embed: jest.fn(async (inputs: readonly string[]) => {
      if (options.embedError !== undefined) throw options.embedError;
      const vector = options.queryVector ?? [1, 0];
      return {
        vectors: inputs.map(() => vector),
        model: 'text-embedding-3-small',
        provider: 'openai',
        tokensUsed: 11,
        tokensCost: 1,
        latencyMs: 3,
      };
    }),
  } as unknown as EmbeddingGeneratorService;

  const salts = {
    search: jest.fn(async (_tenantId: string, _query: string, opts?: { pageSize?: number }) => ({
      data: [
        {
          id: 'p-fever',
          name: 'Dolo 650mg Tablet',
          schedule: 'OTC',
          price: '32.50',
          exact: true,
        },
      ].slice(0, opts?.pageSize ?? 20),
      meta: { page: 1, pageSize: opts?.pageSize ?? 20, total: 1, totalPages: 1, hasNext: false, hasPrev: false },
    })),
  } as unknown as SaltEngineService;

  const audit = { record: jest.fn(async () => undefined) } as unknown as AuditService;

  const products = options.products ?? PRODUCTS;
  const prisma = {
    product: {
      findMany: jest.fn(async (args: { where?: { id?: { in?: string[] } } }) => {
        const ids = args.where?.id?.in;
        return products.filter(
          (product) =>
            product.status !== 'INACTIVE' && (ids === undefined || ids.includes(product.id)),
        );
      }),
    },
  } as unknown as ExtendedPrismaClient;

  const service = new SemanticSearchService(generator, store, salts, audit, prisma);
  const embed = generator.embed as jest.Mock;
  return { service, store, glasses: { audit, salts }, embed };
}

describe('SemanticSearchService.search', () => {
  it('ranks products by cosine similarity with the query vector', async () => {
    const h = makeHarness({ queryVector: [1, 0.3] });

    const result = await h.service.search('tenant-1', 'fever');

    expect(result.mode).toBe('semantic');
    expect(result.degraded).toBe(false);
    expect(result.degradedReason).toBeNull();
    expect(result.model).toBe('text-embedding-3-small');
    expect(result.results.map((hit) => hit.id)).toEqual(['p-fever', 'p-cold']);
    expect(result.results[0]?.score).toBeGreaterThan(result.results[1]?.score ?? 1);
    expect(result.results[0]?.exact).toBe(false);
    expect(result.total).toBe(2);
    expect(h.glasses.audit.record).not.toHaveBeenCalled();
  });

  it('honours minScore and limit', async () => {
    const h = makeHarness();

    const result = await h.service.search('tenant-1', 'fever', { minScore: 0.99, limit: 1 });

    expect(result.results).toHaveLength(1);
    expect(result.results[0]?.id).toBe('p-fever');
  });

  it('drops hits whose product is no longer active', async () => {
    const products = PRODUCTS.map((product) =>
      product.id === 'p-cold' ? { ...product, status: 'INACTIVE' } : product,
    );
    const h = makeHarness({ products });

    const result = await h.service.search('tenant-1', 'fever');

    expect(result.results.map((hit) => hit.id)).toEqual(['p-fever']);
  });

  it('rejects an empty query', async () => {
    const h = makeHarness();

    await expect(h.service.search('tenant-1', '   ')).rejects.toThrow('q must not be empty.');
  });

  it('falls back to lexical search when the feature is disabled', async () => {
    const h = makeHarness({ embedError: new AiFeatureDisabledError('semantic_search') });

    const result = await h.service.search('tenant-1', 'fever');

    expect(result.mode).toBe('lexical');
    expect(result.degraded).toBe(true);
    expect(result.degradedReason).toBe('FEATURE_DISABLED');
    expect(result.model).toBeNull();
    expect(result.results[0]?.score).toBeNull();
    expect(result.results[0]?.exact).toBe(true);
  });

  it('maps budget and configuration failures to stable reasons', async () => {
    const budget = makeHarness({ embedError: new AiBudgetExceededError(100, 100) });
    const config = makeHarness({ embedError: new AiConfigurationError('no key') });

    expect((await budget.service.search('tenant-1', 'fever')).degradedReason).toBe(
      'BUDGET_EXHAUSTED',
    );
    expect((await config.service.search('tenant-1', 'fever')).degradedReason).toBe(
      'AI_NOT_CONFIGURED',
    );
  });

  it('falls back when the index is empty rather than returning nothing', async () => {
    const h = makeHarness({ stored: [] });

    const result = await h.service.search('tenant-1', 'fever');

    expect(result.mode).toBe('lexical');
    expect(result.degradedReason).toBe('INDEX_EMPTY');
  });

  it('ignores embeddings from a different vector space', async () => {
    const stored = storedRows().map((row) => ({ ...row, dimension: 3 }));
    const h = makeHarness({ stored });

    const result = await h.service.search('tenant-1', 'fever');

    expect(result.degradedReason).toBe('INDEX_EMPTY');
  });

  it('falls back when the provider returns an unusable vector', async () => {
    const h = makeHarness({ queryVector: [] });

    const result = await h.service.search('tenant-1', 'fever');

    expect(result.degradedReason).toBe('EMBEDDING_INVALID');
  });

  it('propagates a non-AI error instead of masking it as degradation', async () => {
    const h = makeHarness({ embedError: new Error('programming bug') });

    await expect(h.service.search('tenant-1', 'fever')).rejects.toThrow('programming bug');
  });
});

describe('SemanticSearchService.reindex', () => {
  it('embeds only stale products and reports what remains', async () => {
    const h = makeHarness();
    const { embeddingContentHash, buildProductEmbeddingText } = await import(
      '../../src/modules/embeddings'
    );
    const fever = PRODUCTS[0] as EmbeddableProduct;
    (h.store.indexState as jest.Mock).mockResolvedValue(
      new Map([
        [
          'p-fever',
          {
            model: 'text-embedding-3-small',
            contentHash: embeddingContentHash(buildProductEmbeddingText(fever)),
          },
        ],
      ]),
    );

    const result = await h.service.reindex('tenant-1', 'user-1', { limit: 10 });

    expect(h.embed).toHaveBeenCalledTimes(1);
    expect(h.embed).toHaveBeenCalledWith([expect.stringContaining('Cetirizine 10mg Tablet')]);
    expect(result.indexed).toBe(1);
    expect(result.unchanged).toBe(1);
    expect(result.remaining).toBe(0);
    expect(h.store.upsertMany).toHaveBeenCalledTimes(1);
    expect(h.glasses.audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'ai.semantic_index.rebuilt', actorId: 'user-1' }),
    );
  });

  it('does no provider call when every row is current', async () => {
    const h = makeHarness();
    const { embeddingContentHash, buildProductEmbeddingText } = await import(
      '../../src/modules/embeddings'
    );
    (h.store.indexState as jest.Mock).mockResolvedValue(
      new Map(
        PRODUCTS.map((product) => [
          product.id,
          {
            model: 'text-embedding-3-small',
            contentHash: embeddingContentHash(buildProductEmbeddingText(product as EmbeddableProduct)),
          },
        ]),
      ),
    );

    const result = await h.service.reindex('tenant-1', 'user-1');

    expect(h.embed).not.toHaveBeenCalled();
    expect(result.indexed).toBe(0);
    expect(result.unchanged).toBe(2);
    expect(result.remaining).toBe(0);
  });

  it('re-embeds a product whose text changed even under the same model', async () => {
    const h = makeHarness();
    (h.store.indexState as jest.Mock).mockResolvedValue(
      new Map(
        PRODUCTS.map((product) => [
          product.id,
          { model: 'text-embedding-3-small', contentHash: 'old-hash' },
        ]),
      ),
    );

    const result = await h.service.reindex('tenant-1', 'user-1', { limit: 1 });

    expect(result.indexed).toBe(1);
    expect(result.remaining).toBe(1);
  });

  it('fails loudly when AI is unavailable, because there is nothing to fall back to', async () => {
    const h = makeHarness({ embedError: new AiFeatureDisabledError('semantic_search') });

    await expect(h.service.reindex('tenant-1', 'user-1')).rejects.toBeInstanceOf(
      AiFeatureDisabledError,
    );
    expect(h.glasses.audit.record).not.toHaveBeenCalled();
  });

  it('removes embeddings for products that are gone', async () => {
    const h = makeHarness();
    (h.store.deleteForProductsNotIn as jest.Mock).mockResolvedValue(3);

    const result = await h.service.reindex('tenant-1', 'user-1');

    expect(h.store.deleteForProductsNotIn).toHaveBeenCalledWith(
      expect.arrayContaining(['p-fever', 'p-cold']),
      'text-embedding-3-small',
    );
    expect(result.removed).toBe(3);
  });
});
