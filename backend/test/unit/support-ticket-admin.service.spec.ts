import type { SupportTicketSummary } from '@medichain/shared-types';

import {
  BusinessRuleViolationError,
  NotFoundError,
} from '../../src/common/exceptions/domain.exception';
import { SupportTicketAdminService } from '../../src/modules/support/application/support-ticket-admin.service';

const TENANT = '11111111-1111-1111-1111-111111111111';
const TICKET = '33333333-3333-3333-3333-333333333333';
const ASSIGNEE = '44444444-4444-4444-4444-444444444444';
const ACTOR = '55555555-5555-5555-5555-555555555555';

const SUMMARY: SupportTicketSummary = {
  id: TICKET,
  tenantId: TENANT,
  organisationId: 'org-1',
  orderId: null,
  ticketNo: 'TKT-0001',
  subject: 'Short delivery',
  category: 'DELIVERY',
  priority: 'HIGH',
  status: 'IN_PROGRESS',
  assigneeId: ASSIGNEE,
  raisedBy: null,
  description: null,
  resolvedAt: null,
  closedAt: null,
  createdAt: '2026-12-02T09:00:00.000Z',
};

function makeService(options: {
  locked?: { status: string; assignee_id: string | null } | null;
  assignee?: { id: string } | null;
} = {}) {
  const { locked = { status: 'OPEN', assignee_id: null }, assignee = { id: ASSIGNEE } } = options;

  const update = jest.fn(async () => ({}));
  const findUser = jest.fn(async () => assignee);
  const tx = { supportTicket: { update }, user: { findFirst: findUser } };
  const transaction = jest.fn(async (fn: (client: unknown) => Promise<unknown>) => fn(tx));
  const lockById = jest.fn(async () => locked);
  const recordInTransaction = jest.fn(async () => undefined);
  const getById = jest.fn(async () => SUMMARY);

  const uow = { transaction, lockById } as unknown as ConstructorParameters<
    typeof SupportTicketAdminService
  >[0];
  const audit = { recordInTransaction } as unknown as ConstructorParameters<
    typeof SupportTicketAdminService
  >[1];
  const tickets = { getById } as unknown as ConstructorParameters<
    typeof SupportTicketAdminService
  >[2];

  return {
    service: new SupportTicketAdminService(uow, audit, tickets),
    transaction,
    update,
    findUser,
    recordInTransaction,
    getById,
  };
}

describe('SupportTicketAdminService — assign', () => {
  it('returns not-found for a ticket outside the tenant', async () => {
    const { service } = makeService({ locked: null });

    await expect(service.assign(TENANT, TICKET, ASSIGNEE, ACTOR)).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });

  it('refuses to assign a closed ticket', async () => {
    const { service, update } = makeService({ locked: { status: 'CLOSED', assignee_id: null } });

    await expect(service.assign(TENANT, TICKET, ASSIGNEE, ACTOR)).rejects.toBeInstanceOf(
      BusinessRuleViolationError,
    );
    expect(update).not.toHaveBeenCalled();
  });

  it('refuses an assignee who is not an active tenant user', async () => {
    const { service, update } = makeService({ assignee: null });

    await expect(service.assign(TENANT, TICKET, ASSIGNEE, ACTOR)).rejects.toBeInstanceOf(
      BusinessRuleViolationError,
    );
    expect(update).not.toHaveBeenCalled();
  });

  it('assigns an open ticket and moves it to IN_PROGRESS', async () => {
    const { service, update, recordInTransaction, getById } = makeService();

    const result = await service.assign(TENANT, TICKET, ASSIGNEE, ACTOR);

    expect(update).toHaveBeenCalledWith({
      where: { id: TICKET },
      data: { assigneeId: ASSIGNEE, status: 'IN_PROGRESS' },
    });
    expect(recordInTransaction).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        action: 'support.ticket.assigned',
        changes: {
          assigneeId: { from: null, to: ASSIGNEE },
          status: { from: 'OPEN', to: 'IN_PROGRESS' },
        },
      }),
    );
    expect(getById).toHaveBeenCalledWith(TENANT, TICKET);
    expect(result).toBe(SUMMARY);
  });

  it('keeps the status when assigning a ticket already in progress', async () => {
    const { service, update } = makeService({
      locked: { status: 'IN_PROGRESS', assignee_id: null },
    });

    await service.assign(TENANT, TICKET, ASSIGNEE, ACTOR);

    expect(update).toHaveBeenCalledWith({
      where: { id: TICKET },
      data: { assigneeId: ASSIGNEE },
    });
  });
});

describe('SupportTicketAdminService — status', () => {
  it('rejects a transition the state machine does not allow', async () => {
    const { service, update } = makeService({
      locked: { status: 'CLOSED', assignee_id: null },
    });

    await expect(service.changeStatus(TENANT, TICKET, 'OPEN', undefined, ACTOR)).rejects.toBeInstanceOf(
      BusinessRuleViolationError,
    );
    expect(update).not.toHaveBeenCalled();
  });

  it('sets resolvedAt when moving to RESOLVED', async () => {
    const { service, update, recordInTransaction } = makeService({
      locked: { status: 'IN_PROGRESS', assignee_id: ASSIGNEE },
    });

    await service.changeStatus(TENANT, TICKET, 'RESOLVED', 'fixed the pick list', ACTOR);

    expect(update).toHaveBeenCalledWith({
      where: { id: TICKET },
      data: { status: 'RESOLVED', resolvedAt: expect.any(Date) },
    });
    expect(recordInTransaction).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        action: 'support.ticket.status_changed',
        changes: { status: { from: 'IN_PROGRESS', to: 'RESOLVED' } },
        metadata: { actorId: ACTOR, note: 'fixed the pick list' },
      }),
    );
  });

  it('clears resolvedAt when reopening a resolved ticket', async () => {
    const { service, update } = makeService({
      locked: { status: 'RESOLVED', assignee_id: ASSIGNEE },
    });

    await service.changeStatus(TENANT, TICKET, 'OPEN', undefined, ACTOR);

    expect(update).toHaveBeenCalledWith({
      where: { id: TICKET },
      data: { status: 'OPEN', resolvedAt: null },
    });
  });

  it('sets closedAt when closing', async () => {
    const { service, update } = makeService({
      locked: { status: 'RESOLVED', assignee_id: ASSIGNEE },
    });

    await service.changeStatus(TENANT, TICKET, 'CLOSED', undefined, ACTOR);

    expect(update).toHaveBeenCalledWith({
      where: { id: TICKET },
      data: { status: 'CLOSED', closedAt: expect.any(Date) },
    });
  });
});
