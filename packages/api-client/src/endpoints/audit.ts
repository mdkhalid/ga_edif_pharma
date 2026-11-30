import type { AuditLogPage, AuditOutcome } from '@medichain/shared-types';

import { unwrapPage, type MediChainClient } from '../client';

/**
 * Read-only audit trail client (B2).
 *
 * There is deliberately no `create`, `update` or `delete` here: the store is
 * append-only and the API exposes only a filtered list. Keeping the client's
 * surface as narrow as the server's is what makes that promise visible to
 * every consumer, not just to someone who reads the controller.
 */
export interface ListAuditLogOptions {
  /** Case-insensitive substring of the action, e.g. `auth.login`. */
  readonly action?: string;
  readonly entity?: string;
  readonly outcome?: AuditOutcome;
  readonly actorId?: string;
  readonly correlationId?: string;
  readonly page?: number;
  readonly pageSize?: number;
}

export interface AuditApi {
  list(options?: ListAuditLogOptions): Promise<AuditLogPage>;
}

export function createAuditApi(client: MediChainClient): AuditApi {
  return {
    async list(options = {}) {
      return unwrapPage<AuditLogPage>(
        await client.GET('/audit/logs', { params: { query: options } }),
      );
    },
  };
}
