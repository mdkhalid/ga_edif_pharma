import type { AuditService } from '../../src/modules/audit';
import {
  AiConfigurationError,
  AiDisabledError,
  AiInvalidResponseError,
  AiUnavailableError,
  type AiProvider,
  type AiProviderConfig,
  type ChatResponse,
  type VisionRequest,
} from '../../src/infra/ai-providers';
import { providerRegistry } from '../../src/modules/ai';
import type { AiRuntimeService, ResolvedAiProvider } from '../../src/modules/ai/ai-runtime.service';
import {
  PrescriptionOcrService,
  type ExtractPrescriptionOcrInput,
} from '../../src/modules/prescriptions/application/prescription-ocr.service';
import { parseOcrResponse } from '../../src/modules/prescriptions/application/prescription-ocr.parser';
import {
  clampConfidence,
  normaliseOcrFields,
  overallConfidenceOf,
} from '../../src/modules/prescriptions/domain/prescription-ocr.types';
import type { PrescriptionRepository } from '../../src/modules/prescriptions/application/prescription.repository.port';
import type { Prescription } from '../../src/modules/prescriptions/domain/prescription.types';
import {
  DependencyUnavailableError,
  NotFoundError,
  ValidationFailedError,
} from '../../src/common/exceptions/domain.exception';

const PROVIDER = 'fake-vision';
const FEATURE = 'prescription_ocr';

const VALID_INPUT: ExtractPrescriptionOcrInput = {
  documentBase64: 'aGVsbG8td29ybGQ=',
  mimeType: 'image/jpeg',
};

const VALID_MODEL_CONTENT = JSON.stringify({
  rawText: 'Dr A. Paracetamol 500mg twice daily.',
  fields: [
    { name: 'doctorName', value: 'Dr A', confidence: 0.92 },
    { name: 'medicines', value: ['Paracetamol 500mg'], confidence: 0.8 },
  ],
});

function makePrescription(overrides: Partial<Prescription> = {}): Prescription {
  const now = new Date('2026-06-01T00:00:00Z');
  return {
    id: 'rx-1',
    tenantId: 't1',
    organisationId: 'o1',
    patientRef: null,
    doctorName: null,
    referenceNumber: null,
    validFrom: new Date('2026-01-01T00:00:00Z'),
    validTo: new Date('2026-12-31T23:59:59Z'),
    status: 'PENDING_VERIFICATION',
    attachmentKey: null,
    attachmentMimeType: null,
    verifiedBy: null,
    verifiedAt: null,
    rejectionReason: null,
    dispensingCount: 0,
    maxDispensings: 0,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

const CLIENT_CONFIG: AiProviderConfig = {
  key: PROVIDER,
  model: 'fake-vision-1',
  apiKey: 'test-key',
  timeoutMs: 1_000,
  maxRetries: 0,
};

function makeVisionProvider(response: Partial<ChatResponse> = {}): {
  provider: AiProvider;
  vision: jest.Mock<Promise<ChatResponse>, [VisionRequest, AiProviderConfig]>;
} {
  const vision = jest.fn<Promise<ChatResponse>, [VisionRequest, AiProviderConfig]>().mockResolvedValue({
    content: VALID_MODEL_CONTENT,
    promptTokens: 100,
    completionTokens: 50,
    model: 'fake-vision-1',
    provider: PROVIDER,
    ...response,
  });

  const provider: AiProvider = {
    key: PROVIDER,
    capabilities: new Set(['vision']),
    chat: jest.fn(),
    vision,
    healthCheck: jest.fn().mockResolvedValue(true),
  };

  return { provider, vision };
}

interface Harness {
  readonly service: PrescriptionOcrService;
  readonly vision: jest.Mock<Promise<ChatResponse>, [VisionRequest, AiProviderConfig]>;
  readonly resolve: jest.Mock<ResolvedAiProvider, [string, string]>;
  readonly findById: jest.Mock;
  readonly record: jest.Mock;
}

function makeHarness(options: {
  resolved?: ResolvedAiProvider;
  resolveError?: Error;
  prescription?: Prescription | null;
  visionResponse?: Partial<ChatResponse>;
  visionError?: Error;
} = {}): Harness {
  const { provider, vision } = makeVisionProvider(options.visionResponse);
  if (options.visionError !== undefined) {
    vision.mockRejectedValue(options.visionError);
  }

  const resolved: ResolvedAiProvider = options.resolved ?? { provider, config: CLIENT_CONFIG };
  const resolve = jest
    .fn<ResolvedAiProvider, [string, string]>()
    .mockImplementation(() => {
      if (options.resolveError !== undefined) throw options.resolveError;
      return resolved;
    });

  const repo = { findById: jest.fn() };
  repo.findById.mockResolvedValue(
    options.prescription === undefined ? makePrescription() : options.prescription,
  );

  const record = jest.fn().mockResolvedValue(undefined);
  const audit = { record } as unknown as AuditService;
  const runtime = { resolve } as unknown as AiRuntimeService;

  return {
    service: new PrescriptionOcrService(runtime, audit, repo as unknown as PrescriptionRepository),
    vision,
    resolve,
    findById: repo.findById,
    record,
  };
}

beforeEach(() => {
  providerRegistry.register(
    PROVIDER,
    {
      provider: PROVIDER,
      apiKey: 'test-key',
      model: 'fake-vision-1',
      costPerToken: 0.5,
      budgetCapPerMonth: 1_000_000,
      features: [FEATURE],
    },
    true,
  );
});

afterEach(() => {
  providerRegistry.unregister(PROVIDER);
});

describe('prescription OCR domain helpers', () => {
  it('clamps out-of-range and non-numeric confidences to [0,1]', () => {
    expect(clampConfidence(1.5)).toBe(1);
    expect(clampConfidence(-2)).toBe(0);
    expect(clampConfidence('0.9')).toBe(0);
    expect(clampConfidence(Number.NaN)).toBe(0);
    expect(clampConfidence(0.42)).toBe(0.42);
  });

  it('drops unknown fields, trims values, and keeps the higher-confidence duplicate', () => {
    const fields = normaliseOcrFields([
      { name: 'doctorName', value: '  Dr A  ', confidence: 0.4 },
      { name: 'doctorName', value: 'Dr B', confidence: 0.9 },
      { name: 'dosage', value: '1 tablet', confidence: 0.99 },
      { name: 'patientRef', value: '   ', confidence: 0.8 },
      { name: 'medicines', value: [' Paracetamol 500mg ', ''], confidence: 0.7 },
    ]);

    expect(fields).toEqual([
      { name: 'doctorName', value: 'Dr B', confidence: 0.9, reviewRequired: true },
      { name: 'medicines', value: ['Paracetamol 500mg'], confidence: 0.7, reviewRequired: true },
    ]);
  });

  it('reports the mean confidence of fields that were actually read', () => {
    const fields = normaliseOcrFields([
      { name: 'doctorName', value: 'Dr A', confidence: 0.8 },
      { name: 'patientRef', value: null, confidence: 0 },
    ]);
    expect(overallConfidenceOf(fields)).toBe(0.8);
    expect(overallConfidenceOf([])).toBe(0);
  });

  it('parses JSON wrapped in a fenced block and surrounding prose', () => {
    const parsed = parseOcrResponse(
      'openai',
      'Here you go:\n```json\n{"rawText":"abc","fields":[{"name":"doctorName","value":"Dr A","confidence":0.9}]}\n```',
    );
    expect(parsed.rawText).toBe('abc');
    expect(parsed.fields).toHaveLength(1);
  });

  it('rejects a response that is not a JSON object', () => {
    expect(() => parseOcrResponse('openai', 'no json here')).toThrow(AiInvalidResponseError);
  });
});

describe('PrescriptionOcrService', () => {
  it('returns review-only fields and meters the provider call', async () => {
    const h = makeHarness();

    const result = await h.service.extract('t1', 'actor-1', 'rx-1', VALID_INPUT);

    expect(result.prescriptionId).toBe('rx-1');
    expect(result.reviewRequired).toBe(true);
    expect(result.autoApplied).toBe(false);
    expect(result.fields).toEqual([
      { name: 'doctorName', value: 'Dr A', confidence: 0.92, reviewRequired: true },
      { name: 'medicines', value: ['Paracetamol 500mg'], confidence: 0.8, reviewRequired: true },
    ]);
    expect(result.overallConfidence).toBe(0.86);
    expect(result.usage).toMatchObject({
      provider: PROVIDER,
      model: 'fake-vision-1',
      tokensUsed: 150,
      tokensCost: 75,
    });

    expect(h.vision).toHaveBeenCalledWith(
      expect.objectContaining({
        image: { base64: 'aGVsbG8td29ybGQ=', mimeType: 'image/jpeg' },
        jsonMode: true,
      }),
      CLIENT_CONFIG,
    );

    expect(h.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'prescription.ocr.extracted',
        entityId: 'rx-1',
        metadata: expect.objectContaining({ tokensUsed: 150, fieldCount: 2, overallConfidence: 0.86 }),
      }),
    );
  });

  it('never mutates the prescription: the repository has no write call', async () => {
    const h = makeHarness();
    await h.service.extract('t1', 'actor-1', 'rx-1', VALID_INPUT);
    expect(h.findById).toHaveBeenCalledWith('t1', 'rx-1');
  });

  it('accepts a provider-fetchable HTTPS URL', async () => {
    const h = makeHarness();
    await h.service.extract('t1', 'actor-1', 'rx-1', {
      documentUrl: 'https://files.example.test/rx.jpg',
    });

    expect(h.vision).toHaveBeenCalledWith(
      expect.objectContaining({ image: { url: 'https://files.example.test/rx.jpg' } }),
      CLIENT_CONFIG,
    );
  });

  it('rejects an unsupported image type before calling the provider', async () => {
    const h = makeHarness();
    await expect(
      h.service.extract('t1', 'actor-1', 'rx-1', {
        documentBase64: 'aGVsbG8=',
        mimeType: 'application/pdf',
      }),
    ).rejects.toBeInstanceOf(ValidationFailedError);

    expect(h.findById).not.toHaveBeenCalled();
    expect(h.vision).not.toHaveBeenCalled();
  });

  it('requires exactly one document source', async () => {
    const h = makeHarness();
    await expect(h.service.extract('t1', 'actor-1', 'rx-1', {})).rejects.toBeInstanceOf(
      ValidationFailedError,
    );
    await expect(
      h.service.extract('t1', 'actor-1', 'rx-1', {
        documentBase64: 'aGVsbG8=',
        documentUrl: 'https://files.example.test/rx.jpg',
        mimeType: 'image/jpeg',
      }),
    ).rejects.toBeInstanceOf(ValidationFailedError);
  });

  it('returns 404 for a prescription outside the tenant', async () => {
    const h = makeHarness({ prescription: null });
    await expect(h.service.extract('t1', 'actor-1', 'missing', VALID_INPUT)).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });

  it('degrades to 503 when AI is disabled', async () => {
    const h = makeHarness({ resolveError: new AiDisabledError() });
    const error = await captureError(h.service.extract('t1', 'actor-1', 'rx-1', VALID_INPUT));

    expect(error).toBeInstanceOf(DependencyUnavailableError);
    expect((error as DependencyUnavailableError).meta).toMatchObject({ reason: 'AI_DISABLED' });
    expect(h.vision).not.toHaveBeenCalled();
  });

  it('degrades to 503 when the feature is not enabled', async () => {
    const h = makeHarness({
      resolveError: new AiConfigurationError('AI feature "prescription_ocr" is disabled.'),
    });

    const error = await captureError(h.service.extract('t1', 'actor-1', 'rx-1', VALID_INPUT));

    expect(error).toBeInstanceOf(DependencyUnavailableError);
    expect((error as DependencyUnavailableError).meta).toMatchObject({
      reason: 'AI_CONFIGURATION_ERROR',
    });
  });

  it('degrades to 503 before spending when the budget is exhausted', async () => {
    const h = makeHarness();
    providerRegistry.incrementCalls(PROVIDER, 2_000_000);

    const error = await captureError(h.service.extract('t1', 'actor-1', 'rx-1', VALID_INPUT));

    expect(error).toBeInstanceOf(DependencyUnavailableError);
    expect((error as DependencyUnavailableError).meta).toMatchObject({
      reason: 'AI_BUDGET_EXCEEDED',
    });
    expect(h.vision).not.toHaveBeenCalled();
  });

  it('degrades to 503 when the provider is unavailable and audits the failure', async () => {
    const h = makeHarness({ visionError: new AiUnavailableError(PROVIDER) });

    const error = await captureError(h.service.extract('t1', 'actor-1', 'rx-1', VALID_INPUT));

    expect(error).toBeInstanceOf(DependencyUnavailableError);
    expect(h.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'prescription.ocr.failed',
        outcome: 'FAILURE',
        metadata: { reason: 'AI_UNAVAILABLE' },
      }),
    );
  });

  it('degrades to 503 when the model returns malformed JSON', async () => {
    const h = makeHarness({ visionResponse: { content: 'I cannot read this.' } });

    const error = await captureError(h.service.extract('t1', 'actor-1', 'rx-1', VALID_INPUT));

    expect(error).toBeInstanceOf(DependencyUnavailableError);
    expect(h.record).toHaveBeenCalledWith(
      expect.objectContaining({
        metadata: { reason: 'AI_INVALID_RESPONSE' },
      }),
    );
  });

  it('degrades to 503 when the provider cannot do vision', async () => {
    const visionless: AiProvider = {
      key: PROVIDER,
      capabilities: new Set(['chat']),
      chat: jest.fn(),
      healthCheck: jest.fn(),
    };
    const h = makeHarness({
      resolved: { provider: visionless, config: CLIENT_CONFIG },
    });

    const error = await captureError(h.service.extract('t1', 'actor-1', 'rx-1', VALID_INPUT));

    expect(error).toBeInstanceOf(DependencyUnavailableError);
  });
});

describe('AiProviderRegistry', () => {
  it('rotates a key without losing counters and can unregister a provider', () => {
    providerRegistry.incrementCalls(PROVIDER, 12);
    providerRegistry.rotateKey(PROVIDER, 'rotated-key');

    const entry = providerRegistry.getEntry(PROVIDER);
    expect(entry?.config.apiKey).toBe('rotated-key');
    expect(entry?.callCountThisSession).toBe(1);
    expect(entry?.budgetSpentThisMonth).toBe(12);
    expect(entry?.lastRotatedAt).toBeDefined();

    expect(providerRegistry.unregister(PROVIDER)).toBe(true);
    expect(providerRegistry.getEntry(PROVIDER)).toBeUndefined();
  });
});

async function captureError(promise: Promise<unknown>): Promise<Error> {
  try {
    await promise;
  } catch (err) {
    if (err instanceof Error) return err;
    return new Error(String(err));
  }
  throw new Error('Expected the promise to reject, but it resolved.');
}
