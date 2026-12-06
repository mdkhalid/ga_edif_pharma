import type { OffsetPaginated } from './common';

/**
 * Prescription shapes as they cross the wire (P8 / admin queue).
 *
 * The server's domain object holds `Date`s and `Money`; neither survives JSON.
 * These are the string-serialised forms both the API and its consumers compile
 * against — a fourth hand-written copy in the admin portal would drift.
 */
export type PrescriptionStatus = 'PENDING_VERIFICATION' | 'VERIFIED' | 'REJECTED' | 'EXPIRED';

export type VerificationDecision = 'APPROVE' | 'REJECT';

export interface PrescriptionSummary {
  readonly id: string;
  readonly organisationId: string;
  readonly patientRef: string | null;
  readonly doctorName: string | null;
  readonly referenceNumber: string | null;
  /** ISO 8601. */
  readonly validFrom: string;
  /** ISO 8601; null means the prescription has no expiry. */
  readonly validTo: string | null;
  readonly status: PrescriptionStatus;
  readonly attachmentKey: string | null;
  readonly attachmentMimeType: string | null;
  readonly verifiedBy: string | null;
  /** ISO 8601. */
  readonly verifiedAt: string | null;
  readonly rejectionReason: string | null;
  readonly dispensingCount: number;
  readonly maxDispensings: number;
  /** ISO 8601. */
  readonly createdAt: string;
  /** ISO 8601. */
  readonly updatedAt: string;
}

export type PrescriptionPage = OffsetPaginated<PrescriptionSummary>;

export interface PrescriptionVerificationResult {
  readonly id: string;
}

/** Fields the prescription OCR extraction is allowed to return. */
export type PrescriptionOcrFieldName =
  | 'doctorName'
  | 'patientRef'
  | 'referenceNumber'
  | 'validFrom'
  | 'validTo'
  | 'medicines';

/** One advisory field read from a prescription image. */
export interface PrescriptionOcrFieldSummary {
  readonly name: PrescriptionOcrFieldName;
  readonly value: string | readonly string[] | null;
  /** 0–1; 0 when the field was absent or unreadable. */
  readonly confidence: number;
  /** Always true — a pharmacist must apply the field. */
  readonly reviewRequired: true;
}

export interface PrescriptionOcrUsageSummary {
  readonly provider: string;
  readonly model: string;
  readonly tokensUsed: number;
  /** Fractional paisa; the registry's estimate, not a provider invoice. */
  readonly tokensCost: number;
  readonly latencyMs: number;
  /** ISO 8601. */
  readonly timestamp: string;
}

/**
 * Result of an OCR extraction.
 *
 * `reviewRequired` and `autoApplied` are literal types on purpose: a client
 * cannot compile code that treats OCR output as already applied.
 */
export interface PrescriptionOcrExtractionSummary {
  readonly prescriptionId: string;
  readonly fields: readonly PrescriptionOcrFieldSummary[];
  readonly rawText: string;
  readonly overallConfidence: number;
  readonly reviewRequired: true;
  readonly autoApplied: false;
  readonly usage: PrescriptionOcrUsageSummary;
}
