import type {
  AiConfigSummary,
  AiProviderStatusSummary,
  AiUsageSummary,
} from '@medichain/shared-types';

import { unwrap, unwrapVoid, type MediChainClient } from '../client';
import type { components } from '../generated/schema';

/**
 * Admin AI configuration (`/admin/ai`).
 *
 * Provider keys are write-only: `setKey` accepts one and the API returns a
 * fingerprint. There is no `getKey`, by design — an endpoint that could read a
 * key back would turn a stolen admin session into a stolen provider credential.
 */
export type UpdateAiConfigRequest = components['schemas']['UpdateAiConfigDto'];
export type SetProviderKeyRequest = components['schemas']['SetProviderKeyDto'];

export interface AdminAiApi {
  getConfig(): Promise<AiConfigSummary>;
  /** Partial update; applied without a restart. */
  updateConfig(body: UpdateAiConfigRequest): Promise<AiConfigSummary>;
  listProviders(): Promise<readonly AiProviderStatusSummary[]>;
  setKey(provider: string, body: SetProviderKeyRequest): Promise<AiConfigSummary>;
  clearKey(provider: string): Promise<void>;
  getUsage(): Promise<AiUsageSummary>;
}

export function createAdminAiApi(client: MediChainClient): AdminAiApi {
  return {
    async getConfig() {
      return unwrap<AiConfigSummary>(await client.GET('/admin/ai/config'));
    },

    async updateConfig(body) {
      return unwrap<AiConfigSummary>(await client.PUT('/admin/ai/config', { body }));
    },

    async listProviders() {
      return unwrap<readonly AiProviderStatusSummary[]>(
        await client.GET('/admin/ai/providers'),
      );
    },

    async setKey(provider, body) {
      return unwrap<AiConfigSummary>(
        await client.PUT('/admin/ai/providers/{key}/key', {
          body,
          params: { path: { key: provider } },
        }),
      );
    },

    async clearKey(provider) {
      await unwrapVoid(
        await client.DELETE('/admin/ai/providers/{key}/key', {
          params: { path: { key: provider } },
        }),
      );
    },

    async getUsage() {
      return unwrap<AiUsageSummary>(await client.GET('/admin/ai/usage'));
    },
  };
}
