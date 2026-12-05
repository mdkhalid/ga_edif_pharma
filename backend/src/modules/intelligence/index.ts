// Phase 5: Intelligence module
//
// Exposes provider contract DTOs for contract validation and rollout.
// When FF_PROVIDER_CONTRACTS_ENABLED is toggled on the generated client's
// contract suite validates these shapes against the OpenAPI spec.
//
// The ExplainabilitySummary type lives in @medichain/backend/src/modules/ai
// to avoid a circular dependency.
export * from './provider.dto';
