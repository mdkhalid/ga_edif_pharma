import { AiConfigurationError, AiDisabledError } from '../../src/infra/ai-providers';
import type { AppConfigService } from '../../src/config/app-config.service';
import { AiRuntimeService } from '../../src/modules/ai';
import { providerRegistry } from '../../src/modules/ai/ai.types';

type AiConfig = AppConfigService['ai'];

function makeConfig(overrides: Partial<AiConfig> = {}): AppConfigService {
  const ai: AiConfig = {
    enabled: true,
    defaultProvider: 'openai',
    defaultModel: 'gpt-4o-mini',
    apiKey: 'key-1',
    baseUrl: '',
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
  return { ai } as unknown as AppConfigService;
}

afterEach(() => {
  providerRegistry.unregister('openai');
  providerRegistry.unregister('anthropic');
});

describe('AiRuntimeService', () => {
  it('registers the configured provider on init with its feature list', () => {
    const runtime = new AiRuntimeService(makeConfig());
    runtime.onModuleInit();

    const entry = providerRegistry.getEntry('openai');
    expect(entry?.enabled).toBe(true);
    expect(entry?.config.model).toBe('gpt-4o-mini');
    expect(entry?.config.features).toEqual(['prescription_ocr']);
    expect(entry?.config.budgetCapPerMonth).toBeGreaterThan(0);
  });

  it('resolves a provider and capability for an enabled feature', () => {
    const runtime = new AiRuntimeService(makeConfig());
    runtime.onModuleInit();

    const resolved = runtime.resolve('prescription_ocr', 'vision');
    expect(resolved.provider.key).toBe('openai');
    expect(resolved.provider.capabilities.has('vision')).toBe(true);
    expect(resolved.config.apiKey).toBe('key-1');
  });

  it('uses a rotated key on the next resolve, with no restart', () => {
    const runtime = new AiRuntimeService(makeConfig());
    runtime.onModuleInit();

    expect(runtime.resolve('prescription_ocr', 'vision').config.apiKey).toBe('key-1');

    providerRegistry.rotateKey('openai', 'key-2');

    expect(runtime.resolve('prescription_ocr', 'vision').config.apiKey).toBe('key-2');
  });

  it('fails closed when AI is disabled', () => {
    const runtime = new AiRuntimeService(makeConfig({ enabled: false }));
    runtime.onModuleInit();

    expect(() => runtime.resolve('prescription_ocr', 'vision')).toThrow(AiDisabledError);
  });

  it('rejects a feature that is not enabled', () => {
    const runtime = new AiRuntimeService(makeConfig());
    runtime.onModuleInit();

    expect(() => runtime.resolve('semantic_search', 'embedding')).toThrow(AiConfigurationError);
  });

  it('rejects a capability the provider does not advertise', () => {
    const runtime = new AiRuntimeService(makeConfig());
    runtime.onModuleInit();

    expect(() => runtime.resolve('prescription_ocr', 'ocr')).toThrow(AiConfigurationError);
  });

  it('fails clearly for a configured provider with no installed adapter', () => {
    const runtime = new AiRuntimeService(makeConfig({ defaultProvider: 'anthropic' }));
    runtime.onModuleInit();

    expect(() => runtime.resolve('prescription_ocr', 'vision')).toThrow(AiConfigurationError);
  });
});
