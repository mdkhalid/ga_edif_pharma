import { Injectable, Logger } from '@nestjs/common';

import {
  OtpPurpose,
  SessionRevokedReason,
  UserStatus,
  type UserSummary,
} from '@medichain/shared-types';

import {
  BusinessRuleViolationError,
  ConflictError,
  NotFoundError,
  ValidationFailedError,
} from '../../../common/exceptions/domain.exception';
import { UnitOfWork, type TransactionClient } from '../../../database/unit-of-work';
import { AuditService } from '../../audit';
import type { InviteUserDto } from '../api/dto/invite-user.dto';
import { normaliseEmail, normalisePhone, otpDestination } from '../domain/identifier';
import { OtpService } from './services/otp.service';
import { PasswordService } from './services/password.service';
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
 * ## Why self-deactivation and self-role-editing are refused
 *
 * A tenant administrator who deactivates their own account loses the ability to
 * reactivate it, because the route needs `user:write` they can no longer obtain.
 * The same is true of removing their own last privileged role. Both are
 * lockouts, not security improvements, so they are blocked at the source.
 *
 * ## The invite pattern
 *
 * `invite` creates the account `PENDING_VERIFICATION` with a password nobody
 * knows and issues a reset code, so the invitee proves control of the mailbox
 * before a session can exist. This is the same mechanism onboarding uses to
 * provision an organisation's first administrator; nobody, including the
 * inviter, ever holds another person's credential.
 */
@Injectable()
export class UserAdminService {
  private readonly logger = new Logger(UserAdminService.name);

  constructor(
    private readonly uow: UnitOfWork,
    private readonly audit: AuditService,
    private readonly sessions: SessionService,
    private readonly users: UserQueryService,
    private readonly passwords: PasswordService,
    private readonly otp: OtpService,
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

  async invite(tenantId: string, dto: InviteUserDto): Promise<UserSummary> {
    const email = normaliseEmail(dto.email);
    const phone = normalisePhone(dto.phone);

    if (email === null && phone === null) {
      throw new ValidationFailedError('An email address or phone number is required to invite an account.');
    }

    const destination = otpDestination(email ?? phone ?? '');
    if (destination === null) {
      throw new ValidationFailedError('The email address or phone number is not valid.');
    }

    // Expensive and independent of the transaction, so it runs before the lock is
    // taken rather than holding a connection through argon2.
    const passwordHash = await this.passwords.hashUnknown();
    const roleIds = [...new Set(dto.roleIds)];

    const userId = await this.uow.transaction(async (tx) => {
      const existing = await tx.user.findFirst({
        where: { tenantId, deletedAt: null, ...(email !== null ? { email } : { phone }) },
        select: { id: true },
      });
      if (existing !== null) {
        throw new ConflictError('An account with these contact details already exists in this tenant.');
      }

      if (dto.organisationId !== undefined) {
        const organisation = await tx.organisation.findFirst({
          where: { id: dto.organisationId, tenantId },
          select: { id: true },
        });
        if (organisation === null) throw new NotFoundError('Organisation not found.');
      }

      const roles = await tx.role.findMany({
        where: { id: { in: roleIds }, tenantId },
        select: { id: true },
      });
      if (roles.length !== roleIds.length) {
        throw new BusinessRuleViolationError(
          'One or more roles were not found in this tenant. Only tenant roles can be assigned.',
        );
      }

      const created = await tx.user.create({
        data: {
          tenantId,
          organisationId: dto.organisationId ?? null,
          email,
          phone,
          fullName: dto.fullName.trim(),
          passwordHash,
          status: UserStatus.PENDING_VERIFICATION,
        },
        select: { id: true },
      });

      await tx.userRole.createMany({
        data: roles.map((role) => ({ userId: created.id, roleId: role.id })),
      });

      await this.audit.recordInTransaction(tx, {
        tenantId,
        action: 'user.invited',
        entity: 'User',
        entityId: created.id,
        actorEmail: email,
        metadata: {
          roleIds,
          ...(dto.organisationId === undefined ? {} : { organisationId: dto.organisationId }),
          channel: email === null ? 'phone' : 'email',
        },
      });

      return created.id;
    });

    // Delivery is best-effort: the account is already committed, and the invitee
    // can always claim it through the ordinary forgot-password flow. A mail outage
    // must not turn a successful invite into a 500 that tempts a duplicate retry.
    try {
      await this.otp.issue({
        destination,
        purpose: OtpPurpose.RESET_PASSWORD,
        userId,
        tenantId,
      });
    } catch (error) {
      this.logger.warn(
        `Invitation for user ${userId} was created but the claim code could not be delivered: ` +
          `${error instanceof Error ? error.message : 'unknown error'}`,
      );
    }

    return this.users.getById(tenantId, userId);
  }

  async grantRole(
    tenantId: string,
    userId: string,
    roleId: string,
    actorId: string,
  ): Promise<UserSummary> {
    if (userId === actorId) {
      throw new BusinessRuleViolationError('You cannot change your own role assignments.');
    }

    await this.uow.transaction(async (tx) => {
      await this.assertUserAndRole(tx, tenantId, userId, roleId);

      const existing = await tx.userRole.findFirst({
        where: { userId, roleId },
        select: { id: true },
      });
      if (existing !== null) {
        throw new ConflictError('The user already holds this role.');
      }

      await tx.userRole.create({ data: { userId, roleId } });

      await this.audit.recordInTransaction(tx, {
        tenantId,
        action: 'user.role.granted',
        entity: 'User',
        entityId: userId,
        metadata: { roleId },
      });
    });

    await this.sessions.invalidateGrantsForUsers([userId]);
    return this.users.getById(tenantId, userId);
  }

  async revokeRole(
    tenantId: string,
    userId: string,
    roleId: string,
    actorId: string,
  ): Promise<UserSummary> {
    if (userId === actorId) {
      throw new BusinessRuleViolationError('You cannot change your own role assignments.');
    }

    const removed = await this.uow.transaction(async (tx) => {
      await this.assertUserAndRole(tx, tenantId, userId, roleId);

      const deleted = await tx.userRole.deleteMany({ where: { userId, roleId } });

      if (deleted.count > 0) {
        await this.audit.recordInTransaction(tx, {
          tenantId,
          action: 'user.role.revoked',
          entity: 'User',
          entityId: userId,
          metadata: { roleId },
        });
      }

      return deleted.count;
    });

    // A role changes the flattened capability set cached per session, so both the
    // grant and the revoke must drop it for the change to apply on the next request.
    if (removed > 0) await this.sessions.invalidateGrantsForUsers([userId]);
    return this.users.getById(tenantId, userId);
  }

  /**
   * Proves the user and the role both belong to this tenant.
   *
   * The role check is what stops a tenant administrator from assigning a global
   * platform role (`SUPER_ADMIN`, `tenantId: null`) to anyone: a role from this
   * tenant's set is the only thing reachable here.
   */
  private async assertUserAndRole(
    tx: TransactionClient,
    tenantId: string,
    userId: string,
    roleId: string,
  ): Promise<void> {
    const user = await tx.user.findFirst({
      where: { id: userId, tenantId, deletedAt: null },
      select: { id: true },
    });
    if (user === null) throw new NotFoundError('User not found.');

    const role = await tx.role.findFirst({
      where: { id: roleId, tenantId },
      select: { id: true },
    });
    if (role === null) throw new NotFoundError('Role not found in this tenant.');
  }
}
