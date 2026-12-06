import { Module } from '@nestjs/common';

import { AiRuntimeService } from './ai-runtime.service';

/**
 * Phase 5: Intelligence
 *
 * Provides the runtime that binds the configured AI provider to a concrete
 * adapter and registers it with the metering registry. Feature modules import
 * this module and depend on `AiRuntimeService`; they never construct a provider
 * themselves.
 */
@Module({
  providers: [AiRuntimeService],
  exports: [AiRuntimeService],
})
export class AiModule {}
