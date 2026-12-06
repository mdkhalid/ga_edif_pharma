import { Inject, Injectable } from '@nestjs/common';

import {
  DependencyUnavailableError,
  NotFoundError,
  ValidationFailedError,
} from '../../../common/exceptions/domain.exception';
import {
  AiConfigurationError,
  isDegradableAiError,
} from '../../../infra/ai-providers';
import { AuditService } from '../../audit';
import { AiRuntimeService, callAiProvider } from '../../ai';
import { PRESCRIPTION_REPOSITORY, type PrescriptionRepository } from './prescription.repository.port';
import {
  isSupportedOcrMimeType,
  normaliseOcrFields,
  overallConfidenceOf,
  type OcrSupportedMimeType,
  type PrescriptionOcrExtraction,
} from '../domain/prescription-ocr.types';
import { parseOcrResponse } from './prescription-ocr.parser';

/** Largest image accepted for a single extraction (5 MiB decoded). */
export const MAX_OCR_DOCUMENT_BYTES = 5 * 1024 * 1024;

const DATA_URL_PREFIX = /^data:[^;]+;base64,/i;
const BASE64_PATTERN = /^[A-Za-z0-9+/]+={0,2}$/;

export interface ExtractPrescriptionOcrInput {
  /** Raw base64 bytes or a `data:<mime>;base64,` URL. */
  readonly documentBase64?: string;
  /** HTTPS URL the provider can fetch directly. Exactly one source is allowed. */
  readonly documentUrl?: string;
  /** Required with `documentBase64`; ignored for a URL. */
  readonly mimeType?: string;
}

type NormalisedDocument =
  | { readonly kind: 'base64'; readonly base64: string; readonly mimeType: OcrSupportedMimeType }
  | { readonly kind: 'url'; readonly url: string };

/**
 * Phase 5 feature: prescription OCR.
 *
 * Reads an uploaded prescription image through the configured AI provider and
 * returns candidate fields for a pharmacist to review. It deliberately has no
 * write path: nothing here calls `PrescriptionRepository.updateStatus`, and the
 * result type's `autoApplied: false` records that at the contract level.
 *
 * Failure is a degraded capability, not an outage. Every AI-specific failure
 * becomes `DependencyUnavailableError`, so the caller's prescription workflow
 * (upload, manual entry, verification) keeps working when AI does not.
 */
@Injectable()
export class PrescriptionOcrService {
  constructor(
    private readonly ai: AiRuntimeService,
    private readonly audit: AuditService,
    @Inject(PRESCRIPTION_REPOSITORY) private readonly repo: PrescriptionRepository,
  ) {}

  async extract(
    tenantId: string,
    actorId: string,
    prescriptionId: string,
    input: ExtractPrescriptionOcrInput,
  ): Promise<PrescriptionOcrExtraction> {
    const document = normaliseDocument(input);

    const prescription = await this.repo.findById(tenantId, prescriptionId);
    if (!prescription) {
      throw new NotFoundError('Prescription');
    }

    let resolved;
    try {
      resolved = await this.ai.resolve('prescription_ocr', 'vision');
    } catch (err) {
      throw toDependencyError(err);
    }

    let call;
    try {
      call = await callAiProvider(resolved.config.key, 'prescription_ocr', async () => {
        const vision = resolved.provider.vision;
        if (vision === undefined) {
          throw new AiConfigurationError(
            `AI provider "${resolved.config.key}" does not implement vision.`,
          );
        }

        const response = await vision(
          {
            image:
              document.kind === 'base64'
                ? { base64: document.base64, mimeType: document.mimeType }
                : { url: document.url },
            prompt: PRESCRIPTION_OCR_PROMPT,
            jsonMode: true,
            temperature: 0,
          },
          resolved.config,
        );
        const parsed = parseOcrResponse(resolved.config.key, response.content);

        return {
          data: parsed,
          tokensUsed: response.promptTokens + response.completionTokens,
          model: response.model,
        };
      });
    } catch (err) {
      await this.recordFailure(tenantId, actorId, prescriptionId, err);
      throw toDependencyError(err);
    }

    const fields = normaliseOcrFields(call.data.fields);
    const overallConfidence = overallConfidenceOf(fields);

    await this.audit.record({
      tenantId,
      action: 'prescription.ocr.extracted',
      entity: 'Prescription',
      entityId: prescriptionId,
      actorId,
      metadata: {
        provider: call.metadata.provider,
        model: call.metadata.model,
        tokensUsed: call.metadata.tokensUsed,
        tokensCost: call.metadata.tokensCost,
        latencyMs: call.metadata.latencyMs,
        fieldCount: fields.length,
        overallConfidence,
      },
    });

    return {
      prescriptionId,
      fields,
      rawText: call.data.rawText,
      overallConfidence,
      reviewRequired: true,
      autoApplied: false,
      usage: {
        provider: call.metadata.provider,
        model: call.metadata.model,
        tokensUsed: call.metadata.tokensUsed,
        tokensCost: call.metadata.tokensCost,
        latencyMs: call.metadata.latencyMs,
        timestamp: call.metadata.timestamp,
      },
    };
  }

  private async recordFailure(
    tenantId: string,
    actorId: string,
    prescriptionId: string,
    err: unknown,
  ): Promise<void> {
    // Never log the document or the extracted text: audit metadata is widely
    // readable and immutable, and a prescription is sensitive health data.
    const reason = isDegradableAiError(err) ? err.code : 'AI_UNKNOWN_ERROR';
    await this.audit.record({
      tenantId,
      action: 'prescription.ocr.failed',
      entity: 'Prescription',
      entityId: prescriptionId,
      actorId,
      outcome: 'FAILURE',
      metadata: { reason },
    });
  }
}

function normaliseDocument(input: ExtractPrescriptionOcrInput): NormalisedDocument {
  const hasBase64 = (input.documentBase64 ?? '').trim().length > 0;
  const hasUrl = (input.documentUrl ?? '').trim().length > 0;

  if (hasBase64 === hasUrl) {
    throw new ValidationFailedError(
      'Provide exactly one of documentBase64 or documentUrl.',
    );
  }

  if (hasUrl) {
    const url = (input.documentUrl ?? '').trim();
    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch {
      throw new ValidationFailedError('documentUrl is not a valid URL.');
    }
    if (parsed.protocol !== 'https:') {
      throw new ValidationFailedError('documentUrl must use HTTPS.');
    }
    return { kind: 'url', url: parsed.toString() };
  }

  const mimeType = (input.mimeType ?? '').trim().toLowerCase();
  if (!isSupportedOcrMimeType(mimeType)) {
    throw new ValidationFailedError(
      `Unsupported prescription document type "${input.mimeType ?? ''}". ` +
        'Upload a JPEG, PNG or WebP image.',
    );
  }

  const base64 = (input.documentBase64 ?? '').replace(DATA_URL_PREFIX, '').replace(/\s+/g, '');
  if (base64.length === 0) {
    throw new ValidationFailedError('The prescription document is empty.');
  }
  if (!BASE64_PATTERN.test(base64)) {
    throw new ValidationFailedError('The prescription document is not valid base64.');
  }

  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
  const decodedBytes = Math.floor((base64.length * 3) / 4) - padding;
  if (decodedBytes > MAX_OCR_DOCUMENT_BYTES) {
    throw new ValidationFailedError(
      `The prescription document exceeds the ${MAX_OCR_DOCUMENT_BYTES} byte limit.`,
    );
  }

  return { kind: 'base64', base64, mimeType };
}

function toDependencyError(err: unknown): unknown {
  if (isDegradableAiError(err)) {
    return new DependencyUnavailableError('AI prescription OCR', { reason: err.code });
  }
  return err;
}

/**
 * Prompt sent with the image.
 *
 * "json" appears explicitly because OpenAI's `json_object` mode rejects a
 * request whose prompt does not mention JSON. The schema is restated in the
 * prompt as well as enforced by the parser, because a model that is told the
 * exact field names invents fewer of its own.
 */
const PRESCRIPTION_OCR_PROMPT = [
  'You extract fields from a pharmacy prescription image.',
  'Return a single JSON object only, with no prose and no markdown fences.',
  'Schema:',
  '{"rawText": string, "fields": [{"name": string, "value": string | string[] | null, "confidence": number}]}',
  'Allowed field names: doctorName, patientRef, referenceNumber, validFrom, validTo, medicines.',
  'Rules:',
  '- validFrom and validTo must be ISO-8601 dates (YYYY-MM-DD).',
  '- medicines is an array of strings exactly as written, including strength and form.',
  '- confidence is a number from 0 to 1; use 0 when a field is absent or unreadable.',
  '- Never guess, never invent a medicine, and never approve or verify the prescription.',
  '- Return an empty fields array when the image cannot be read.',
].join('\n');
