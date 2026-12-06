import { Module } from '@nestjs/common';

import { ENCRYPTION_KEYS, EncryptionService, buildKeyring } from '../../common/utils/encryption.service';
import { AiAdminController } from './api/ai-admin.controller';
import { AiRuntimeService } from './ai-runtime.service';
import { AiSettingsService } from './ai-settings.service';

/**
 * Phase 5: Intelligence
 *
 * Owns runtime AI configuration and the bridge from that configuration to a
 * concrete provider adapter:
 *
 *   - `AiSettingsService` reads `platform_setting` (30-second cache) and keeps
 *     provider keys encrypted at rest.
 *   - `AiRuntimeService` registers the configured provider with the metering
 *     registry and resolves a capability for a feature.
 *   - `AiAdminController` is the operator surface for switching provider,
 *     rotating a key, flipping a feature flag and reading token/cost usage.
 *
 * Feature modules import this module and depend on `AiRuntimeService`; they
 * never construct a provider or read a key themselves.
 */
@Module({
  controllers: [AiAdminController],
  providers: [
    // The keyring is stateless and built from the environment. Provided here
    // (rather than importing IAM, which owns the user-facing crypto) so this
    // module has no dependency on the identity context just to decrypt a key.
    { provide: ENCRYPTION_KEYS, useFactory: () => buildKeyring(process.env) },
    EncryptionService,
    AiSettingsService,
    AiRuntimeService,
  ],
  exports: [AiRuntimeService, AiSettingsService],
})
export class AiModule {}
