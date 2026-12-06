import { AiAdminController } from '../../src/modules/ai/api/ai-admin.controller';
import type { AiRuntimeService } from '../../src/modules/ai/ai-runtime.service';
import type { AiConfigSummary, AiSettingsService } from '../../src/modules/ai/ai-settings.service';
import { aiUsageLedger, providerRegistry } from '../../src/modules/ai/ai.types';

const CONFIG: AiConfigSummary = {
  enabled: true,
  defaultProvider: 'openai',
  defaultModel: 'gpt-4o-mini',
  timeoutMs: 30_000,
  maxRetries: 2,
  monthlyBudgetUsd: 200,
  features: {
    prescriptionOcr: true,
    semanticSearch: false,
    demandForecast: false,
    descriptionEnrich: false,
  },
  providers: [
    {
      provider: 'openai',
      isDefault: true,
      hasKey: true,
      keyFingerprint: '0123456789ab',
      baseUrl: null,
    },
    {
      provider: 'custom',
      isDefault: false,
      hasKey: false,
      keyFingerprint: null,
      baseUrl: 'https://llm.example.test/v1',
    },
  ],
};

function makeController(): {
  controller: AiAdminController;
  settings: jest.Mocked<AiSettingsService>;
} {
  const settings = {
    getAdminConfig: jest.fn(async () => CONFIG),
    updateConfig: jest.fn(async () => CONFIG),
    setProviderKey: jest.fn(async () => CONFIG),
    clearProviderKey: jest.fn(async () => true),
  } as unknown as jest.Mocked<AiSettingsService>;

  const runtime = {
    getClient: jest.fn((provider: string) => {
      if (provider === 'openai') {
        return { capabilities: new Set(['chat', 'vision', 'embedding']) };
      }
      throw new Error('no adapter');
    }),
  } as unknown as AiRuntimeService;

  return { controller: new AiAdminController(settings, runtime), settings };
}

beforeEach(() => {
  providerRegistry.register(
    'openai',
    {
      provider: 'openai',
      apiKey: 'sk-test',
      model: 'gpt-4o-mini',
      features: ['prescription_ocr'],
    },
    true,
  );
  aiUsageLedger.reset();
});

afterEach(() => {
  providerRegistry.unregister('openai');
  aiUsageLedger.reset();
});

describe('AiAdminController', () => {
  it('returns the configuration without a key', async () => {
    const { controller } = makeController();

    const response = await controller.getConfig();

    expect(response.data).toEqual(CONFIG);
    expect(JSON.stringify(response.data)).not.toContain('sk-test');
  });

  it('enriches each provider with registry state and capabilities', async () => {
    const { controller } = makeController();
    providerRegistry.incrementCalls('openai', 15);

    const response = await controller.listProviders();
    const openai = response.data.find((provider) => provider.provider === 'openai');
    const custom = response.data.find((provider) => provider.provider === 'custom');

    expect(openai).toMatchObject({
      registered: true,
      enabled: true,
      capabilities: ['chat', 'vision', 'embedding'],
      callsThisSession: 1,
      spendThisSession: 15,
    });
    // A configured provider with no installed adapter is still listed, so an
    // operator can see and remove it, but it advertises nothing it cannot do.
    expect(custom).toMatchObject({ registered: false, capabilities: [] });
  });

  it('returns per-feature usage from the ledger', async () => {
    const { controller } = makeController();
    aiUsageLedger.record(
      {
        feature: 'prescription_ocr',
        provider: 'openai',
        model: 'gpt-4o-mini',
        tokensUsed: 150,
        tokensCost: 75,
        latencyMs: 900,
        timestamp: '2026-06-01T00:00:00Z',
      },
      true,
    );

    const response = await controller.usage();

    expect(response.data.byFeature).toEqual([
      {
        feature: 'prescription_ocr',
        calls: 1,
        failures: 0,
        tokensUsed: 150,
        tokensCost: 75,
        averageLatencyMs: 900,
        lastCalledAt: '2026-06-01T00:00:00Z',
      },
    ]);
  });
});
