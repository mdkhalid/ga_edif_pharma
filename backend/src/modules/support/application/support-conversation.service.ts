import { randomBytes } from 'node:crypto';

import { Inject, Injectable } from '@nestjs/common';

import type {
  SupportMessageSummary,
  SupportThread,
  SupportTicketStatus,
  SupportTicketSummary,
} from '@medichain/shared-types';

import {
  BusinessRuleViolationError,
  NotFoundError,
  ValidationFailedError,
} from '../../../common/exceptions/domain.exception';
import { ExtendedPrismaClient, PRISMA_EXTENDED } from '../../../database/prisma.service';
import { UnitOfWork } from '../../../database/unit-of-work';
import { AuditService } from '../../audit';
import type {
  CreateSupportTicketDto,
  ListMySupportTicketsQuery,
  PostSupportMessageDto,
} from '../api/dto/support-ticket-write.dto';
import { SupportTicketQueryService } from './support-ticket-query.service';

interface MessageRow {
  readonly id: string;
  readonly ticketId: string;
  readonly authorId: string | null;
  readonly authorType: string;
  readonly body: string;
  readonly isInternal: boolean;
  readonly createdAt: Date;
}

/**
 * The support conversation: raising a ticket, reading a thread, replying.
 *
 * ## Two audiences, one table
 *
 * A customer sees only their own organisation's tickets and never an internal
 * note; staff see the tenant's queue and everything in it. The buyer visibility
 * filter is applied **in the query** (`isInternal: false`), not by filtering the
 * response afterwards, so an internal remark cannot leak through a forgotten
 * branch — and a cross-organisation ticket is a 404, never a 403, matching the
 * rest of the platform.
 *
 * ## Why a buyer reply can reopen a resolved ticket
 *
 * `RESOLVED` means staff believe it is fixed. A reply from the buyer is evidence
 * that it is not, so the ticket returns to `OPEN` rather than accepting a reply
 * that nobody will pick up. `CLOSED` is terminal and refuses replies.
 */
@Injectable()
export class SupportConversationService {
  constructor(
    @Inject(PRISMA_EXTENDED) private readonly prisma: ExtendedPrismaClient,
    private readonly uow: UnitOfWork,
    private readonly audit: AuditService,
    private readonly tickets: SupportTicketQueryService,
  ) {}

  async raise(
    tenantId: string,
    organisationId: string,
    actorId: string,
    dto: CreateSupportTicketDto,
  ): Promise<SupportTicketSummary> {
    const ticketId = await this.uow.transaction(async (tx) => {
      if (dto.orderId !== undefined) {
        const order = await tx.customerOrder.findFirst({
          where: { id: dto.orderId, tenantId, organisationId },
          select: { id: true },
        });
        if (order === null) throw new NotFoundError('Order not found.');
      }

      const created = await tx.supportTicket.create({
        data: {
          tenantId,
          organisationId,
          orderId: dto.orderId ?? null,
          ticketNo: ticketNumber(),
          subject: dto.subject.trim(),
          category: dto.category ?? 'OTHER',
          priority: dto.priority ?? 'NORMAL',
          status: 'OPEN',
          raisedBy: actorId,
          description: dto.description?.trim() ?? null,
        },
        select: { id: true },
      });

      await this.audit.recordInTransaction(tx, {
        tenantId,
        action: 'support.ticket.raised',
        entity: 'SupportTicket',
        entityId: created.id,
        metadata: { organisationId },
      });

      return created.id;
    });

    return this.tickets.getById(tenantId, ticketId);
  }

  listMine(
    tenantId: string,
    organisationId: string,
    query: ListMySupportTicketsQuery,
  ): Promise<Awaited<ReturnType<SupportTicketQueryService['list']>>> {
    return this.tickets.list(tenantId, {
      status: query.status,
      page: query.page,
      pageSize: query.pageSize,
      organisationId,
    });
  }

  async buyerThread(
    tenantId: string,
    organisationId: string,
    ticketId: string,
  ): Promise<SupportThread> {
    const ticket = await this.tickets.getById(tenantId, ticketId);
    if (ticket.organisationId !== organisationId) {
      throw new NotFoundError('Support ticket not found.');
    }
    return { ticket, messages: await this.messages(tenantId, ticketId, true) };
  }

  async staffThread(tenantId: string, ticketId: string): Promise<SupportThread> {
    const ticket = await this.tickets.getById(tenantId, ticketId);
    return { ticket, messages: await this.messages(tenantId, ticketId, false) };
  }

  async addBuyerMessage(
    tenantId: string,
    organisationId: string,
    ticketId: string,
    actorId: string,
    dto: PostSupportMessageDto,
  ): Promise<SupportThread> {
    const body = requireBody(dto.body);

    await this.uow.transaction(async (tx) => {
      const locked = await this.uow.lockById<{
        status: SupportTicketStatus;
        organisation_id: string;
      }>(tx, 'support_ticket', ticketId, tenantId);
      if (locked === null || locked.organisation_id !== organisationId) {
        throw new NotFoundError('Support ticket not found.');
      }
      if (locked.status === 'CLOSED') {
        throw new BusinessRuleViolationError('A closed ticket cannot receive a reply.');
      }

      const reopened = locked.status === 'RESOLVED';
      if (reopened) {
        await tx.supportTicket.update({
          where: { id: ticketId },
          data: { status: 'OPEN', resolvedAt: null },
        });
      }

      await tx.supportMessage.create({
        data: {
          tenantId,
          ticketId,
          authorId: actorId,
          authorType: 'CUSTOMER',
          body,
          isInternal: false,
        },
      });

      await this.audit.recordInTransaction(tx, {
        tenantId,
        action: 'support.message.added',
        entity: 'SupportTicket',
        entityId: ticketId,
        metadata: { authorType: 'CUSTOMER', reopened },
      });
    });

    return this.buyerThread(tenantId, organisationId, ticketId);
  }

  async addStaffMessage(
    tenantId: string,
    ticketId: string,
    actorId: string,
    dto: PostSupportMessageDto,
  ): Promise<SupportThread> {
    const body = requireBody(dto.body);
    const internal = dto.internal ?? false;

    await this.uow.transaction(async (tx) => {
      const locked = await this.uow.lockById<{ status: SupportTicketStatus }>(
        tx,
        'support_ticket',
        ticketId,
        tenantId,
      );
      if (locked === null) throw new NotFoundError('Support ticket not found.');
      if (locked.status === 'CLOSED') {
        throw new BusinessRuleViolationError('A closed ticket cannot receive a reply.');
      }

      await tx.supportMessage.create({
        data: {
          tenantId,
          ticketId,
          authorId: actorId,
          authorType: 'STAFF',
          body,
          isInternal: internal,
        },
      });

      await this.audit.recordInTransaction(tx, {
        tenantId,
        action: 'support.message.added',
        entity: 'SupportTicket',
        entityId: ticketId,
        metadata: { authorType: 'STAFF', internal },
      });
    });

    return this.staffThread(tenantId, ticketId);
  }

  private async messages(
    tenantId: string,
    ticketId: string,
    buyerVisible: boolean,
  ): Promise<SupportMessageSummary[]> {
    const rows = await this.prisma.supportMessage.findMany({
      where: {
        tenantId,
        ticketId,
        ...(buyerVisible ? { isInternal: false } : {}),
      },
      select: {
        id: true,
        ticketId: true,
        authorId: true,
        authorType: true,
        body: true,
        isInternal: true,
        createdAt: true,
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });

    return (rows as unknown as readonly MessageRow[]).map((row) => ({
      id: row.id,
      ticketId: row.ticketId,
      authorId: row.authorId,
      authorType: row.authorType as SupportMessageSummary['authorType'],
      body: row.body,
      isInternal: row.isInternal,
      createdAt: row.createdAt.toISOString(),
    }));
  }
}

function requireBody(value: string): string {
  const body = value.trim();
  if (body === '') throw new ValidationFailedError('A message cannot be empty.');
  return body;
}

/** `TKT-` plus 8 hex characters. The unique index catches the rare collision. */
function ticketNumber(): string {
  return `TKT-${randomBytes(4).toString('hex').toUpperCase()}`;
}
