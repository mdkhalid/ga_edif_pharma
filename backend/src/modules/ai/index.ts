// Phase 5: Intelligence module stub
// This module will hold provider-contract DTOs, embedding services,
// and audit-explainability surfaces as the Intelligence phase unfolds.

/**
 * Provider contract DTOs will be added here as Phase 5 progresses.
 * Each provider gets a typed request/response shape validated against
 * the upstream OpenAPI specification.
 */

// Embedding / vector-store types will be added here.
// Currently this module is a placeholder; concrete implementations
// will be wired when the RAG pipeline is prototyped.

export {}

/**
 * Audit explainability surface types.
 *
 * When the explainability flag (FF_EXPLAINABILITY_SURFACE_ENABLED) is on,
 * backend audit entries can be rendered into a consumer-friendly UI surface
 * in the admin portal. Shapes will be added alongside the audit service
 * enhancements.
 */
export type ExplainabilitySummary = {
  readonly decision: string;
  readonly rationale: string;
  readonly supportingEvidence: readonly string[];
};
