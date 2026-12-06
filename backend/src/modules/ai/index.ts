// Phase 5: Intelligence module — public barrel.
//
// Cross-module consumers import from here only. The registry and metering
// helpers live in `ai.types.ts`; the runtime that binds a configured provider
// to an adapter lives in `ai-runtime.service.ts`; the operator-facing settings
// live in `ai-settings.service.ts`.

export * from './ai.types';
export * from './ai-runtime.service';
export * from './ai-settings.service';
export * from './ai.module';
