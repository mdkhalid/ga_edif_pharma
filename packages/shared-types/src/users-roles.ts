import type { OffsetPaginated } from './common';
import type { Capability, UserStatus } from './enums';

/**
 * Users and roles as they cross the wire (B2, read-only).
 *
 * These shapes are deliberately narrower than the `User`/`Role` tables. The
 * password hash, TOTP secret, recovery-code digests, lockout counters and
 * session data never leave the server; a support viewer needs identity and
 * status, not the material needed to take over an account. `roles` and
 * `capabilities` are role codes / capability strings, resolved server-side from
 * the join tables so the client cannot be handed a row it should not see.
 */
export interface UserSummary {
  readonly id: string;
  /** `null` only for the platform super-admin, who belongs to no tenant. */
  readonly tenantId: string | null;
  readonly email: string | null;
  /** E.164. */
  readonly phone: string | null;
  readonly fullName: string;
  readonly status: UserStatus;
  readonly organisationId: string | null;
  /** Role codes, e.g. `PHARMACIST`. */
  readonly roles: readonly string[];
  readonly mfaEnabled: boolean;
  /** ISO 8601. */
  readonly lastLoginAt: string | null;
  /** ISO 8601. */
  readonly createdAt: string;
}

export type UserPage = OffsetPaginated<UserSummary>;

export interface RoleSummary {
  readonly id: string;
  /** `null` for the seeded platform roles. */
  readonly tenantId: string | null;
  readonly code: string;
  readonly name: string;
  readonly description: string | null;
  /** Seeded roles referenced by code in authorisation rules. */
  readonly isSystem: boolean;
  /** Capability strings, e.g. `user:read`. */
  readonly capabilities: readonly string[];
  readonly userCount: number;
  /** ISO 8601. */
  readonly createdAt: string;
}

export type RolePage = OffsetPaginated<RoleSummary>;

/**
 * Adds one capability to a tenant-defined role.
 *
 * The capability is a `Capability` value rather than a free string so a typo is
 * rejected before it reaches the database, where an unknown string would grant
 * nothing and fail silently.
 */
export interface GrantCapabilityRequest {
  readonly capability: Capability;
}

/**
 * Invites a staff account.
 *
 * At least one of `email`/`phone` is required; the account is created
 * `PENDING_VERIFICATION` with a password nobody knows and is claimed through the
 * password-reset flow. `roleIds` must be tenant roles.
 */
export interface InviteUserRequest {
  readonly email?: string;
  readonly phone?: string;
  readonly fullName: string;
  readonly organisationId?: string;
  readonly roleIds: readonly string[];
}

/** Grants one tenant role to one user. */
export interface GrantRoleRequest {
  readonly roleId: string;
}
