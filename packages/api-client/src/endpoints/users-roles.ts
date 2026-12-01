import type { RolePage, UserPage, UserStatus } from '@medichain/shared-types';

import { unwrapPage, type MediChainClient } from '../client';

/**
 * Read-only users/roles directory client (B2).
 *
 * There is deliberately no create, update, deactivate or grant method: the API
 * exposes only filtered lists, and the client's surface stays as narrow as the
 * server's. Account and role mutations are a separate, higher-risk slice.
 */
export interface ListUsersOptions {
  /** Case-insensitive substring of name, email or phone. */
  readonly search?: string;
  readonly status?: UserStatus;
  /** Exact role code, e.g. `PHARMACIST`. */
  readonly role?: string;
  readonly organisationId?: string;
  readonly page?: number;
  readonly pageSize?: number;
}

export interface ListRolesOptions {
  /** Case-insensitive substring of the code or display name. */
  readonly search?: string;
  readonly page?: number;
  readonly pageSize?: number;
}

export interface UsersApi {
  list(options?: ListUsersOptions): Promise<UserPage>;
}

export interface RolesApi {
  list(options?: ListRolesOptions): Promise<RolePage>;
}

export function createUsersApi(client: MediChainClient): UsersApi {
  return {
    async list(options = {}) {
      return unwrapPage<UserPage>(
        await client.GET('/users', { params: { query: options } }),
      );
    },
  };
}

export function createRolesApi(client: MediChainClient): RolesApi {
  return {
    async list(options = {}) {
      return unwrapPage<RolePage>(
        await client.GET('/roles', { params: { query: options } }),
      );
    },
  };
}
