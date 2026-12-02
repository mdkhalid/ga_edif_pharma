import { Injectable } from '@nestjs/common';

import { SessionRevokedReason, type UserStatus, type UserSummary } from '@medichain/shared-types';

import {
  BusinessRuleViolationError,
  ConflictError,
  NotFoundError,
} from '../../../common/exceptions/domain.exception';
import { UnitOfWork } from '../../../database/unit-of-work';
import { AuditService } from '../../audit';
import { SessionService } from './services/session.service';
import { UserQueryService } from './user-query.service';

/**
 * Account lifecycle writes for the back office (B2 write slice).
 *
 * ## Why deactivation is not a delete
 *
 * The audit trail, orders and sessions all reference the account. A soft delete
 * keeps that history readable and makes reinstatement a status change rather
 * than a re-creation with a new id. `deletedAt` is reserved for a separate,
 * harder operation; these routes move between `ACTIVE` and `DEACTIVATED`.
 *
 * ## What makes deactivation immediate
 *
 * Two independent mechanisms, deliberately both:
 *
 *   1. `SessionAuthority` refuses any grant for a user whose status is not
 *      `ACTIVE`, so an outstanding access token stops working on its next
 *      request even if revocation fails.
 *   2. Every session is revoked here so the refresh tokens are unusable too.
 *
 * Neither alone is sufficient: the guard check does not invalidate the refresh
 * token, and revocation does not cover a request already in flight.
 *
 * ## Why self-deactivation is refused
 *
 * A tenant administrator who deactivates their own account loses the ability to
 * reactivate it, because the route needs `user:write` they can no longer obtain.
 * That is a lockout, not a security improvement, so it is blocked at the source.
 */
@Injectable()
export class UserAdminService {
  constructor(
    private readonly uow: UnitOfWork,
    private readonly audit: AuditService,
    private readonly sessions: SessionService,
    private readonly users: UserQueryService,
  ) {}

  async deactivate(tenantId: string, userId: string, actorId: string): Promise<UserSummary> {
    if (userId === actorId) {
      throw new BusinessRuleViolationError('You cannot deactivate your own account.');
    }

    await this.uow.transaction(async (tx) => {
      const locked = await this.uow.lockById<{ status: UserStatus }>(tx, 'user', userId, tenantId);
      if (locked === null) throw new NotFoundError('User not found.');

      if (locked.status === 'DEACTIVATED') {
        throw new ConflictError('The account is already deactivated.');
      }

      await tx.user.update({ where: { id: userId }, data: { status: 'DEACTIVATED' } });

      await this.audit.recordInTransaction(tx, {
        tenantId,
        action: 'user.deactivated',
        entity: 'User',
        entityId: userId,
        changes: { status: { from: locked.status, to: 'DEACTIVATED' } },
      });
    });

    await this.sessions.revokeAllForUser(userId, SessionRevokedReason.ADMIN_FORCED);
    return this.users.getById(tenantId, userId);
  }

  async reactivate(tenantId: string, userId: string): Promise<UserSummary> {
    await this.uow.transaction(async (tx) => {
      const locked = await this.uow.lockById<{ status: UserStatus }>(tx, 'user', userId, tenantId);
      if (locked === null) throw new NotFoundError('User not found.');

      if (locked.status === 'ACTIVE') {
        throw new ConflictError('The account is already active.');
      }
      if (locked.status === 'PENDING_VERIFICATION') {
        throw new BusinessRuleViolationError(
          'The account has not completed contact verification and cannot be reactivated yet.',
        );
      }

      await tx.user.update({ where: { id: userId }, data: { status: 'ACTIVE' } });

      await this.audit.recordInTransaction(tx, {
        tenantId,
        action: 'user.reactivated',
        entity: 'User',
        entityId: userId,
        changes: { status: { from: locked.status, to: 'ACTIVE' } },
      });
    });

    return this.users.getById(tenantId, userId);
  }
}
