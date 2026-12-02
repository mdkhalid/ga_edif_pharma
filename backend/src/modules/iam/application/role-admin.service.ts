import { Injectable } from '@nestjs/common';

import { Capability, type RoleSummary } from '@medichain/shared-types';

import {
  BusinessRuleViolationError,
  NotFoundError,
} from '../../../common/exceptions/domain.exception';
import { UnitOfWork, type TransactionClient } from '../../../database/unit-of-work';
import { AuditService } from '../../audit';
import { RoleQueryService } from './role-query.service';
import { RoleResolver } from './services/role-resolver.service';
import { SessionService } from './services/session.service';

/**
 * Role capability writes for the back office (B2 write slice).
 *
 * ## System roles are read-only here
 *
 * Seeded roles are referenced by code in authorisation rules. Editing
 * `TENANT_ADMIN`'s grants could remove the very capability needed to undo the
 * change, and there is no platform-level recovery UI in this slice. Custom roles
 * are safe to edit because their worst case is "this tenant's extra role lost a
 * permission". System-role management is deliberately left to a platform change
 * with a reviewed migration.
 *
 * ## Making the change take effect now, not in five minutes
 *
 * A capability is checked against a cached grant. There are two caches:
 * `RoleResolver` (keyed by role) and the session grant (per session, holding a
 * flattened capability list). Both are invalidated after the transaction
 * commits — after, not inside, because invalidating before a rollback would
 * repopulate the cache from the old rows and mask the failure. The cost is a
 * tiny window in which an already-cached grant is still accepted; the
 * alternative, invalidating inside the transaction, is wrong in a worse way.
 *
 * ## Unknown capabilities are refused
 *
 * `RoleCapability.capability` is a string, not an enum. An unknown value grants
 * nothing and fails silently, so it is validated against the shared enum here
 * and in the DTO before it can reach the table.
 */
@Injectable()
export class RoleAdminService {
  constructor(
    private readonly uow: UnitOfWork,
    private readonly audit: AuditService,
    private readonly roleResolver: RoleResolver,
    private readonly sessions: SessionService,
    private readonly roles: RoleQueryService,
  ) {}

  async grant(tenantId: string, roleId: string, capability: string): Promise<RoleSummary> {
    assertKnownCapability(capability);

    const affectedUsers = await this.uow.transaction(async (tx) => {
      const locked = await this.uow.lockById<{ is_system: boolean }>(tx, 'role', roleId, tenantId);
      if (locked === null) throw new NotFoundError('Role not found.');
      assertEditable(locked.is_system);

      await tx.roleCapability.upsert({
        where: { roleId_capability: { roleId, capability } },
        create: { roleId, capability },
        update: {},
      });

      await this.audit.recordInTransaction(tx, {
        tenantId,
        action: 'role.capability.granted',
        entity: 'Role',
        entityId: roleId,
        metadata: { capability },
      });

      return this.usersHolding(tx, roleId);
    });

    await this.invalidate(roleId, affectedUsers);
    return this.roles.getById(tenantId, roleId);
  }

  async revoke(tenantId: string, roleId: string, capability: string): Promise<RoleSummary> {
    assertKnownCapability(capability);

    const affectedUsers = await this.uow.transaction(async (tx) => {
      const locked = await this.uow.lockById<{ is_system: boolean }>(tx, 'role', roleId, tenantId);
      if (locked === null) throw new NotFoundError('Role not found.');
      assertEditable(locked.is_system);

      const deleted = await tx.roleCapability.deleteMany({ where: { roleId, capability } });

      // A revoke of a capability the role never had is a no-op, and recording it
      // as a change would put a false row in an append-only log.
      if (deleted.count > 0) {
        await this.audit.recordInTransaction(tx, {
          tenantId,
          action: 'role.capability.revoked',
          entity: 'Role',
          entityId: roleId,
          metadata: { capability },
        });
      }

      return this.usersHolding(tx, roleId);
    });

    await this.invalidate(roleId, affectedUsers);
    return this.roles.getById(tenantId, roleId);
  }

  private async usersHolding(tx: TransactionClient, roleId: string): Promise<string[]> {
    const grants = await tx.userRole.findMany({ where: { roleId }, select: { userId: true } });
    return grants.map((grant) => grant.userId);
  }

  private async invalidate(roleId: string, userIds: readonly string[]): Promise<void> {
    await this.roleResolver.invalidateRole(roleId);
    await this.sessions.invalidateGrantsForUsers(userIds);
  }
}

function assertKnownCapability(capability: string): void {
  const known = (Object.values(Capability) as string[]).includes(capability);
  if (!known) {
    throw new BusinessRuleViolationError(`Unknown capability: ${capability}.`);
  }
}

function assertEditable(isSystem: boolean): void {
  if (isSystem) {
    throw new BusinessRuleViolationError(
      'System role capabilities are fixed by the platform and cannot be changed here.',
    );
  }
}
