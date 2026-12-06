/**
 * Prescription OCR domain types (Phase 5, feature `prescription_ocr`).
 *
 * ## The one rule
 *
 * OCR output is *advisory*. It never mutates a prescription, never changes its
 * status, and never satisfies the server-side dispensing gate. Every field is
 * returned with `reviewRequired: true` so a pharmacist must explicitly accept
 * it before it can affect a decision. The `autoApplied: false` literal on the
 * extraction makes that non-negotiable at the type level: there is no shape in
 * which OCR output claims to have been applied.
 */

/** Fields the extraction is allowed to return. Anything else is discarded. */
export const PRESCRIPTION_OCR_FIELD_NAMES = [
  'doctorName',
  'patientRef',
  'referenceNumber',
  'validFrom',
  'validTo',
  'medicines',
] as const;

export type PrescriptionOcrFieldName = (typeof PRESCRIPTION_OCR_FIELD_NAMES)[number];

/** Image types the vision path accepts. PDFs need a different pipeline. */
export const OCR_SUPPORTED_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;

export type OcrSupportedMimeType = (typeof OCR_SUPPORTED_MIME_TYPES)[number];

/** One field as returned by the model, before validation. */
export interface RawOcrField {
  readonly name: string;
  readonly value: unknown;
  readonly confidence?: unknown;
}

/** One validated field, safe to show to a reviewer. */
export interface PrescriptionOcrField {
  readonly name: PrescriptionOcrFieldName;
  readonly value: string | readonly string[] | null;
  /** 0–1. A missing/unreadable field is 0, not undefined. */
  readonly confidence: number;
  /** Always true — the field is a suggestion until a pharmacist applies it. */
  readonly reviewRequired: true;
}

/** Metering data for the extraction, copied from the registry's call record. */
export interface PrescriptionOcrUsage {
  readonly provider: string;
  readonly model: string;
  readonly tokensUsed: number;
  readonly tokensCost: number;
  readonly latencyMs: number;
  readonly timestamp: string;
}

/** The complete, review-only extraction returned to the caller. */
export interface PrescriptionOcrExtraction {
  readonly prescriptionId: string;
  readonly fields: readonly PrescriptionOcrField[];
  readonly rawText: string;
  /** Mean confidence over the fields that were actually read (0 when none). */
  readonly overallConfidence: number;
  /** Always true — a pharmacist must review the fields. */
  readonly reviewRequired: true;
  /** Always false — OCR does not verify or modify the prescription. */
  readonly autoApplied: false;
  readonly usage: PrescriptionOcrUsage;
}

export function isSupportedOcrMimeType(value: string): value is OcrSupportedMimeType {
  return (OCR_SUPPORTED_MIME_TYPES as readonly string[]).includes(value.toLowerCase());
}

/** Clamp arbitrary model output to a confidence in [0, 1]. */
export function clampConfidence(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

/**
 * Normalise a field value to a non-empty string / string[] / null.
 *
 * Whitespace-only values become null rather than an empty string, so a reviewer
 * sees "not read" instead of a blank field that looks applied.
 */
export function normaliseFieldValue(value: unknown): string | readonly string[] | null {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return String(value);
  }
  if (Array.isArray(value)) {
    const items = value
      .filter((item): item is string => typeof item === 'string')
      .map((item) => item.trim())
      .filter((item) => item.length > 0);
    return items.length > 0 ? items : null;
  }
  return null;
}

function isFieldName(value: string): value is PrescriptionOcrFieldName {
  return (PRESCRIPTION_OCR_FIELD_NAMES as readonly string[]).includes(value);
}

/**
 * Validate and de-duplicate raw model fields.
 *
 * Unknown field names are dropped (a model that invents `dosage` cannot smuggle
 * a new surface into the UI), and when the model returns the same field twice
 * the higher-confidence reading wins.
 */
export function normaliseOcrFields(raw: readonly RawOcrField[]): PrescriptionOcrField[] {
  const byName = new Map<PrescriptionOcrFieldName, PrescriptionOcrField>();

  for (const field of raw) {
    if (!isFieldName(field.name)) continue;

    const value = normaliseFieldValue(field.value);
    if (value === null) continue;

    const candidate: PrescriptionOcrField = {
      name: field.name,
      value,
      confidence: clampConfidence(field.confidence),
      reviewRequired: true,
    };

    const existing = byName.get(field.name);
    if (existing === undefined || candidate.confidence > existing.confidence) {
      byName.set(field.name, candidate);
    }
  }

  // Preserve a stable order regardless of what order the model emitted.
  return PRESCRIPTION_OCR_FIELD_NAMES.flatMap((name) => {
    const field = byName.get(name);
    return field === undefined ? [] : [field];
  });
}

/** Mean confidence over the fields that were read; 0 when nothing was read. */
export function overallConfidenceOf(fields: readonly PrescriptionOcrField[]): number {
  const read = fields.filter((field) => field.value !== null);
  if (read.length === 0) return 0;
  const total = read.reduce((sum, field) => sum + field.confidence, 0);
  return Math.round((total / read.length) * 1_000) / 1_000;
}
