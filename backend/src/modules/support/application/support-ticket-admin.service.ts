import { Injectable } from '@nestjs/common';

import {
  UserStatus,
  canTransitionSupportTicket,
  type SupportTicketStatus,
  type SupportTicketSummary,
} from '@medichain/shared-types';

import {
  BusinessRuleViolationError,
  NotFoundError,
} from '../../../common/exceptions/domain.exception';
import { UnitOfWork } from '../../../database/unit-of-work';
import { AuditService } from '../../audit';
import { SupportTicketQueryService } from './support-ticket-query.service';

/**
 * Support-ticket writes for the back office (B2).
 *
 * Two operations, both audited:
 *
 *   - **Assign** a ticket to an active staff user in the same tenant. An `OPEN`
 *     ticket becomes `IN_PROGRESS`; assigning a ticket that is already being
 *     worked does not change its status.
 *   - **Change status** along the transitions in `SUPPORT_TICKET_TRANSITIONS`.
 *     `CLOSED` is terminal; `RESOLVED → OPEN` is a deliberate reopen.
 *
 * ## Why the ticket row is locked
 *
 * Two admins updating one ticket concurrently — one assigning, one resolving —
 * would otherwise both read `OPEN`, both write, and the second write would
 * silently undo the first. `FOR UPDATE` serialises them; the loser reads the
 * winning state and either proceeds from there or is rejected by the transition
 * check.
 *
 * ## What is deliberately absent
 *
 * Raising a ticket from the buyer side, replying in a thread, and notifications
 * to the assignee are a separate (buyer-facing) surface. This admin slice only
 * moves the workflow along, and the audit row records who moved it.
 */
@Injectable()
export class SupportTicketAdminService {
  constructor(
    private readonly uow: UnitOfWork,
    private readonly audit: AuditService,
    private readonly tickets: SupportTicketQueryService,
  ) {}

  async assign(
    tenantId: string,
    ticketId: string,
    assigneeId: string,
    actorId: string,
  ): Promise<SupportTicketSummary> {
    await this.uow.transaction(async (tx) => {
      const locked = await this.uow.lockById<{
        status: SupportTicketStatus;
        assignee_id: string | null;
      }>(tx, 'support_ticket', ticketId, tenantId);
      if (locked === null) throw new NotFoundError('Support ticket not found.');

      if (locked.status === 'CLOSED') {
        throw new BusinessRuleViolationError('A closed ticket cannot be assigned.');
      }

      const assignee = await tx.user.findFirst({
        where: { id: assigneeId, tenantId, deletedAt: null, status: UserStatus.ACTIVE },
        select: { id: true },
      });
      if (assignee === null) {
        throw new BusinessRuleViolationError(
          'The assignee must be an active user in this tenant.',
        );
      }

      const nextStatus: SupportTicketStatus =
        locked.status === 'OPEN' ? 'IN_PROGRESS' : locked.status;

      await tx.supportTicket.update({
        where: { id: ticketId },
        data: {
          assigneeId,
          ...(nextStatus === locked.status ? {} : { status: nextStatus }),
        },
      });

      await this.audit.recordInTransaction(tx, {
        tenantId,
        action: 'support.ticket.assigned',
        entity: 'SupportTicket',
        entityId: ticketId,
        changes: {
          assigneeId: { from: locked.assignee_id, to: assigneeId },
          ...(nextStatus === locked.status
            ? {}
            : { status: { from: locked.status, to: nextStatus } }),
        },
        metadata: { assigneeId, actorId },
      });
    });

    return this.tickets.getById(tenantId, ticketId);
  }

  async changeStatus(
    tenantId: string,
    ticketId: string,
    status: SupportTicketStatus,
    note: string | undefined,
    actorId: string,
  ): Promise<SupportTicketSummary> {
    await this.uow.transaction(async (tx) => {
      const locked = await this.uow.lockById<{ status: SupportTicketStatus }>(
        tx,
        'support_ticket',
        ticketId,
        tenantId,
      );
      if (locked === null) throw new NotFoundError('Support ticket not found.');

      if (!canTransitionSupportTicket(locked.status, status)) {
        throw new BusinessRuleViolationError(
          `A ticket cannot move from ${locked.status} to ${status}.`,
        );
      }

      const now = new Date();
      await tx.supportTicket.update({
        where: { id: ticketId },
        data: {
          status,
          // A reopen clears the resolution time; otherwise it is set once, on the
          // move to RESOLVED, and left alone.
          ...(status === 'RESOLVED' ? { resolvedAt: now } : {}),
          ...(status === 'OPEN' ? { resolvedAt: null } : {}),
          ...(status === 'CLOSED' ? { closedAt: now } : {}),
        },
      });

      await this.audit.recordInTransaction(tx, {
        tenantId,
        action: 'support.ticket.status_changed',
        entity: 'SupportTicket',
        entityId: ticketId,
        changes: { status: { from: locked.status, to: status } },
        metadata: { actorId, ...(note === undefined ? {} : { note }) },
      });
    });

    return this.tickets.getById(tenantId, ticketId);
  }
}
