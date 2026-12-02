import type {
  Capability,
  InviteUserRequest,
  RolePage,
  RoleSummary,
  UserPage,
  UserStatus,
  UserSummary,
} from '@medichain/shared-types';

import { unwrap, unwrapPage, type MediChainClient } from '../client';

/**
 * Users/roles client.
 *
 * The reads are the B2 viewer. The writes are a narrow, audited slice: change an
 * account's status (session revocation is server-side) and grant or revoke a
 * capability on a tenant-defined role (system roles are refused by the server).
 * There is deliberately no invite or delete method.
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
  /** Creates a pending account and issues a claim code. */
  invite(input: InviteUserRequest): Promise<UserSummary>;
  /** Grants a tenant role. */
  grantRole(id: string, roleId: string): Promise<UserSummary>;
  /** Revokes a tenant role. */
  revokeRole(id: string, roleId: string): Promise<UserSummary>;
  /** Deactivates the account and revokes its sessions server-side. */
  deactivate(id: string): Promise<UserSummary>;
  /** Reactivates a deactivated or suspended account. */
  reactivate(id: string): Promise<UserSummary>;
}

export interface RolesApi {
  list(options?: ListRolesOptions): Promise<RolePage>;
  grantCapability(id: string, capability: Capability): Promise<RoleSummary>;
  revokeCapability(id: string, capability: Capability): Promise<RoleSummary>;
}

export function createUsersApi(client: MediChainClient): UsersApi {
  return {
    async list(options = {}) {
      return unwrapPage<UserPage>(
        await client.GET('/users', { params: { query: options } }),
      );
    },

    async invite(input) {
      return unwrap<UserSummary>(
        await client.POST('/users/invite', {
          body: { ...input, roleIds: [...input.roleIds] },
        }),
      );
    },

    async grantRole(id, roleId) {
      return unwrap<UserSummary>(
        await client.POST('/users/{id}/roles', {
          params: { path: { id } },
          body: { roleId },
        }),
      );
    },

    async revokeRole(id, roleId) {
      return unwrap<UserSummary>(
        await client.DELETE('/users/{id}/roles/{roleId}', {
          params: { path: { id, roleId } },
        }),
      );
    },

    async deactivate(id) {
      return unwrap<UserSummary>(
        await client.POST('/users/{id}/deactivate', { params: { path: { id } } }),
      );
    },

    async reactivate(id) {
      return unwrap<UserSummary>(
        await client.POST('/users/{id}/reactivate', { params: { path: { id } } }),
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

    async grantCapability(id, capability) {
      return unwrap<RoleSummary>(
        await client.POST('/roles/{id}/capabilities', {
          params: { path: { id } },
          body: { capability },
        }),
      );
    },

    async revokeCapability(id, capability) {
      return unwrap<RoleSummary>(
        await client.DELETE('/roles/{id}/capabilities/{capability}', {
          params: { path: { id, capability } },
        }),
      );
    },
  };
}
