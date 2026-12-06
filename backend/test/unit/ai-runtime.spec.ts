import { AiConfigurationError, AiDisabledError, AiFeatureDisabledError } from '../../src/infra/ai-providers';
import { AiRuntimeService } from '../../src/modules/ai';
import type { AiRuntimeSettings, AiSettingsService } from '../../src/modules/ai';
import { providerRegistry } from '../../src/modules/ai/ai.types';

function makeSettings(overrides: Partial<AiRuntimeSettings> = {}): {
  readonly settings: AiSettingsService;
  readonly state: AiRuntimeSettings;
} {
  const state: AiRuntimeSettings = {
    enabled: true,
    defaultProvider: 'openai',
    defaultModel: 'gpt-4o-mini',
    apiKey: 'key-1',
    baseUrl: undefined,
    timeoutMs: 30_000,
    maxRetries: 2,
    monthlyBudgetUsd: 200,
    features: {
      prescriptionOcr: true,
      semanticSearch: false,
      demandForecast: false,
      descriptionEnrich: false,
    },
    ...overrides,
  };

  const settings = {
    getRuntimeSettings: jest.fn(async () => state),
  } as unknown as AiSettingsService;

  return { settings, state };
}

afterEach(() => {
  providerRegistry.unregister('openai');
  providerRegistry.unregister('anthropic');
});

describe('AiRuntimeService', () => {
  it('registers the configured provider on init with its feature list', async () => {
    const { settings } = makeSettings();
    const runtime = new AiRuntimeService(settings);
    await runtime.onModuleInit();

    const entry = providerRegistry.getEntry('openai');
    expect(entry?.enabled).toBe(true);
    expect(entry?.config.model).toBe('gpt-4o-mini');
    expect(entry?.config.features).toEqual(['prescription_ocr']);
    expect(entry?.config.budgetCapPerMonth).toBeGreaterThan(0);
  });

  it('resolves a provider and capability for an enabled feature', async () => {
    const { settings } = makeSettings();
    const runtime = new AiRuntimeService(settings);
    await runtime.onModuleInit();

    const resolved = await runtime.resolve('prescription_ocr', 'vision');
    expect(resolved.provider.key).toBe('openai');
    expect(resolved.provider.capabilities.has('vision')).toBe(true);
    expect(resolved.config.apiKey).toBe('key-1');
  });

  it('picks up a key written through settings on the next resolve, with no restart', async () => {
    const { settings, state } = makeSettings();
    const runtime = new AiRuntimeService(settings);
    await runtime.onModuleInit();

    expect((await runtime.resolve('prescription_ocr', 'vision')).config.apiKey).toBe('key-1');

    // What an admin key rotation does: write the encrypted key to
    // `platform_setting` and evict the settings cache. The runtime must consume
    // the new value without being recreated.
    Object.assign(state, { apiKey: 'key-2' });

    expect((await runtime.resolve('prescription_ocr', 'vision')).config.apiKey).toBe('key-2');
  });

  it('keeps session metering counters when settings are re-applied', async () => {
    const { settings } = makeSettings();
    const runtime = new AiRuntimeService(settings);
    await runtime.onModuleInit();

    providerRegistry.incrementCalls('openai', 25);
    await runtime.resolve('prescription_ocr', 'vision');

    const entry = providerRegistry.getEntry('openai');
    expect(entry?.callCountThisSession).toBe(1);
    expect(entry?.budgetSpentThisMonth).toBe(25);
  });

  it('fails closed when AI is disabled', async () => {
    const { settings } = makeSettings({ enabled: false });
    const runtime = new AiRuntimeService(settings);
    await runtime.onModuleInit();

    await expect(runtime.resolve('prescription_ocr', 'vision')).rejects.toBeInstanceOf(
      AiDisabledError,
    );
  });

  it('rejects a feature that is not enabled', async () => {
    const { settings } = makeSettings();
    const runtime = new AiRuntimeService(settings);
    await runtime.onModuleInit();

    await expect(runtime.resolve('semantic_search', 'embedding')).rejects.toBeInstanceOf(
      AiFeatureDisabledError,
    );
  });

  it('rejects a capability the provider does not advertise', async () => {
    const { settings } = makeSettings();
    const runtime = new AiRuntimeService(settings);
    await runtime.onModuleInit();

    await expect(runtime.resolve('prescription_ocr', 'ocr')).rejects.toBeInstanceOf(
      AiConfigurationError,
    );
  });

  it('fails clearly for an enabled feature with no provider key', async () => {
    const { settings } = makeSettings({ apiKey: '' });
    const runtime = new AiRuntimeService(settings);
    await runtime.onModuleInit();

    await expect(runtime.resolve('prescription_ocr', 'vision')).rejects.toBeInstanceOf(
      AiConfigurationError,
    );
  });

  it('fails clearly for a configured provider with no installed adapter', async () => {
    const { settings } = makeSettings({ defaultProvider: 'anthropic' });
    const runtime = new AiRuntimeService(settings);
    await runtime.onModuleInit();

    await expect(runtime.resolve('prescription_ocr', 'vision')).rejects.toBeInstanceOf(
      AiConfigurationError,
    );
  });
});
