import { ValidationFailedError } from '../../src/common/exceptions/domain.exception';
import type { EncryptionService } from '../../src/common/utils/encryption.service';
import type { AppConfigService } from '../../src/config/app-config.service';
import type { ExtendedPrismaClient } from '../../src/database/prisma.service';
import { AiSettingsService, type AiRuntimeSettings } from '../../src/modules/ai';
import type { AuditService } from '../../src/modules/audit';

/**
 * The settings service is the seam that makes "switch provider / rotate key
 * without a redeploy" true. These tests use an in-memory `platform_setting`
 * and an identity-ish cipher so the behaviours that matter — encryption at
 * rest, cache eviction, provider fallback, validation — are exercised without
 * a database or a real keyring.
 */

const ENV_KEY = 'sk-env-openai';
const ENV_BASE_URL = 'https://api.openai.com/v1';

type Row = {
  key: string;
  category: string;
  type: string;
  value: string | null;
  encryptedValue: string | null;
  updatedBy: string | null;
  version: number;
};

interface Harness {
  readonly service: AiSettingsService;
  readonly rows: Map<string, Row>;
  readonly audit: jest.Mocked<AuditService>;
  readonly findMany: jest.Mock;
}

function makeHarness(options: { ragEnabled?: boolean } = {}): Harness {
  const rows = new Map<string, Row>();
  const audit = { record: jest.fn(async () => undefined) } as unknown as jest.Mocked<AuditService>;

  const prisma = {
    platformSetting: {
      findMany: jest.fn(async ({ where }: { where: { category: string } }) =>
        Array.from(rows.values())
          .filter((row) => row.category === where.category)
          .map((row) => ({
            key: row.key,
            value: row.value,
            encryptedValue: row.encryptedValue,
          })),
      ),
      upsert: jest.fn(
        async ({
          where,
          create,
          update,
        }: {
          where: { key: string };
          create: Omit<Row, 'version'>;
          update: Partial<Row> & { version?: { increment: number } };
        }) => {
          const existing = rows.get(where.key);
          if (existing === undefined) {
            rows.set(where.key, { ...create, version: 1 });
          } else {
            rows.set(where.key, {
              ...existing,
              type: update.type ?? existing.type,
              value: update.value ?? null,
              encryptedValue: update.encryptedValue ?? null,
              updatedBy: update.updatedBy ?? existing.updatedBy,
              version: existing.version + 1,
            });
          }
          return rows.get(where.key);
        },
      ),
      deleteMany: jest.fn(async ({ where }: { where: { key: string } }) => {
        const existed = rows.delete(where.key);
        return { count: existed ? 1 : 0 };
      }),
    },
  } as unknown as ExtendedPrismaClient;

  const encryption = {
    encrypt: (plaintext: string) => Buffer.from(plaintext, 'utf8').toString('base64'),
    decrypt: (envelope: string) => Buffer.from(envelope, 'base64').toString('utf8'),
  } as unknown as EncryptionService;

  const appConfig = {
    ai: {
      enabled: true,
      defaultProvider: 'openai',
      defaultModel: 'gpt-4o-mini',
      embeddingModel: 'text-embedding-3-small',
      apiKey: ENV_KEY,
      baseUrl: ENV_BASE_URL,
      timeoutMs: 30_000,
      maxRetries: 2,
      monthlyBudgetUsd: 200,
      features: {
        prescriptionOcr: true,
        semanticSearch: false,
        demandForecast: false,
        descriptionEnrich: false,
      },
    },
    bootstrapFlags: {
      FF_RAG_ENABLED: options.ragEnabled ?? false,
    },
  } as unknown as AppConfigService;

  const service = new AiSettingsService(appConfig, encryption, audit, prisma);
  return { service, rows, audit, findMany: prisma.platformSetting.findMany as jest.Mock };
}

async function captureError(promise: Promise<unknown>): Promise<Error> {
  try {
    await promise;
  } catch (err) {
    if (err instanceof Error) return err;
    return new Error(String(err));
  }
  throw new Error('Expected the promise to reject, but it resolved.');
}

describe('AiSettingsService', () => {
  it('falls back to bootstrap configuration when no settings are stored', async () => {
    const h = makeHarness();

    const settings: AiRuntimeSettings = await h.service.getRuntimeSettings();

    expect(settings).toEqual({
      enabled: true,
      defaultProvider: 'openai',
      defaultModel: 'gpt-4o-mini',
      apiKey: ENV_KEY,
      baseUrl: ENV_BASE_URL,
      timeoutMs: 30_000,
      maxRetries: 2,
      monthlyBudgetUsd: 200,
      features: {
        prescriptionOcr: true,
        semanticSearch: false,
        demandForecast: false,
        descriptionEnrich: false,
      },
    });
  });

  it('uses FF_RAG_ENABLED as the bootstrap default for semantic search', async () => {
    const h = makeHarness({ ragEnabled: true });

    const settings = await h.service.getRuntimeSettings();

    expect(settings.features.semanticSearch).toBe(true);
  });

  it('caches runtime settings so a hot path does not query on every call', async () => {
    const h = makeHarness();

    await h.service.getRuntimeSettings();
    await h.service.getRuntimeSettings();

    expect(h.findMany).toHaveBeenCalledTimes(1);
  });

  it('persists a partial config update and evicts the cache', async () => {
    const h = makeHarness();
    await h.service.getRuntimeSettings();

    const updated = await h.service.updateConfig(
      'tenant-1',
      { monthlyBudgetUsd: 125, features: { semanticSearch: true } },
      'admin-1',
    );

    expect(updated.monthlyBudgetUsd).toBe(125);
    expect(updated.features.semanticSearch).toBe(true);
    expect(updated.features.prescriptionOcr).toBe(true);

    // The cache must have been evicted, otherwise the next runtime call would
    // keep enforcing the old $200 budget.
    expect((await h.service.getRuntimeSettings()).monthlyBudgetUsd).toBe(125);

    expect(h.audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        tenantId: 'tenant-1',
        action: 'ai.config.updated',
        actorId: 'admin-1',
        metadata: {
          changed: ['features', 'monthlyBudgetUsd'],
          settings: ['ai.feature.semantic_search', 'ai.monthlyBudgetUsd'],
        },
      }),
    );
  });

  it('encrypts a provider key at rest and never returns it', async () => {
    const h = makeHarness();

    const config = await h.service.setProviderKey(
      'tenant-1',
      'openai',
      { apiKey: 'sk-new-secret' },
      'admin-1',
    );

    const stored = h.rows.get('ai.provider.openai.apiKey');
    expect(stored?.type).toBe('SECRET');
    expect(stored?.value).toBeNull();
    expect(stored?.encryptedValue).toBe(
      Buffer.from('sk-new-secret', 'utf8').toString('base64'),
    );
    expect(stored?.encryptedValue).not.toContain('sk-new-secret');

    expect(JSON.stringify(config)).not.toContain('sk-new-secret');
    const openai = config.providers.find((provider) => provider.provider === 'openai');
    expect(openai?.hasKey).toBe(true);
    expect(openai?.keyFingerprint).toMatch(/^[0-9a-f]{12}$/);

    // Runtime resolves the decrypted key; the admin view never does.
    expect((await h.service.getRuntimeSettings()).apiKey).toBe('sk-new-secret');
  });

  it('switches provider at runtime using the key stored for that provider', async () => {
    const h = makeHarness();
    await h.service.setProviderKey(
      'tenant-1',
      'custom',
      { apiKey: 'sk-custom', baseUrl: 'https://llm.example.test/v1' },
      'admin-1',
    );

    await h.service.updateConfig('tenant-1', { defaultProvider: 'custom' }, 'admin-1');
    const settings = await h.service.getRuntimeSettings();

    expect(settings.defaultProvider).toBe('custom');
    expect(settings.apiKey).toBe('sk-custom');
    expect(settings.baseUrl).toBe('https://llm.example.test/v1');

    const config = await h.service.getAdminConfig();
    expect(config.providers.find((p) => p.provider === 'custom')?.isDefault).toBe(true);
  });

  it('does not fall back to the environment key after switching to another provider', async () => {
    const h = makeHarness();

    await h.service.updateConfig('tenant-1', { defaultProvider: 'custom' }, 'admin-1');

    // There is no custom key yet: the OpenAI env key must not be sent to a
    // different endpoint just because it happens to exist.
    expect((await h.service.getRuntimeSettings()).apiKey).toBe('');
  });

  it('clears a stored key and falls back to the environment key for the default provider', async () => {
    const h = makeHarness();
    await h.service.setProviderKey('tenant-1', 'openai', { apiKey: 'sk-stored' }, 'admin-1');

    expect((await h.service.getRuntimeSettings()).apiKey).toBe('sk-stored');

    expect(await h.service.clearProviderKey('tenant-1', 'openai', 'admin-1')).toBe(true);
    expect((await h.service.getRuntimeSettings()).apiKey).toBe(ENV_KEY);

    expect(h.audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'ai.provider.key.cleared',
        metadata: { provider: 'openai', settingKey: 'ai.provider.openai.apiKey' },
      }),
    );
  });

  it('reports a clear result when there was no key to remove', async () => {
    const h = makeHarness();
    expect(await h.service.clearProviderKey('tenant-1', 'custom', 'admin-1')).toBe(false);
    expect(h.audit.record).not.toHaveBeenCalled();
  });

  it('rejects an invalid provider key before writing', async () => {
    const h = makeHarness();

    const error = await captureError(
      h.service.setProviderKey('tenant-1', 'Open AI!', { apiKey: 'sk-x' }, 'admin-1'),
    );

    expect(error).toBeInstanceOf(ValidationFailedError);
    expect(h.rows.size).toBe(0);
  });

  it('rejects an empty key and a non-HTTP base URL', async () => {
    const h = makeHarness();

    await expect(
      h.service.setProviderKey('tenant-1', 'openai', { apiKey: '   ' }, 'admin-1'),
    ).rejects.toBeInstanceOf(ValidationFailedError);

    await expect(
      h.service.setProviderKey(
        'tenant-1',
        'openai',
        { apiKey: 'sk-x', baseUrl: 'file:///etc/passwd' },
        'admin-1',
      ),
    ).rejects.toBeInstanceOf(ValidationFailedError);
  });

  it('rejects out-of-range numeric settings', async () => {
    const h = makeHarness();

    await expect(
      h.service.updateConfig('tenant-1', { timeoutMs: 10 }, 'admin-1'),
    ).rejects.toBeInstanceOf(ValidationFailedError);
    await expect(
      h.service.updateConfig('tenant-1', { maxRetries: 99 }, 'admin-1'),
    ).rejects.toBeInstanceOf(ValidationFailedError);
    await expect(
      h.service.updateConfig('tenant-1', { monthlyBudgetUsd: -1 }, 'admin-1'),
    ).rejects.toBeInstanceOf(ValidationFailedError);
  });
});
