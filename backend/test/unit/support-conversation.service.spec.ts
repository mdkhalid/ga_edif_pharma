import type { SupportTicketSummary } from '@medichain/shared-types';

import {
  BusinessRuleViolationError,
  NotFoundError,
} from '../../src/common/exceptions/domain.exception';
import { SupportConversationService } from '../../src/modules/support/application/support-conversation.service';

const TENANT = '11111111-1111-1111-1111-111111111111';
const ORG = '22222222-2222-2222-2222-222222222222';
const OTHER_ORG = '33333333-3333-3333-3333-333333333333';
const TICKET = '44444444-4444-4444-4444-444444444444';
const ACTOR = '55555555-5555-5555-5555-555555555555';

const TICKET_SUMMARY: SupportTicketSummary = {
  id: TICKET,
  tenantId: TENANT,
  organisationId: ORG,
  orderId: null,
  ticketNo: 'TKT-ABCD1234',
  subject: 'Short delivery',
  category: 'DELIVERY',
  priority: 'NORMAL',
  status: 'OPEN',
  assigneeId: null,
  raisedBy: ACTOR,
  description: null,
  resolvedAt: null,
  closedAt: null,
  createdAt: '2026-12-02T09:00:00.000Z',
};

function makeService(options: {
  locked?: { status: string; organisation_id: string } | null;
  order?: { id: string } | null;
  ticket?: SupportTicketSummary | null;
  messages?: Array<Record<string, unknown>>;
} = {}) {
  const {
    locked = { status: 'OPEN', organisation_id: ORG },
    order = null,
    ticket = TICKET_SUMMARY,
    messages = [],
  } = options;

  const createTicket = jest.fn(async (_args: Record<string, unknown>) => ({ id: TICKET }));
  const updateTicket = jest.fn(async (_args: Record<string, unknown>) => ({}));
  const createMessage = jest.fn(async (_args: Record<string, unknown>) => ({}));
  const findOrder = jest.fn(async (_args: Record<string, unknown>) => order);
  const findMessages = jest.fn(async (_args: Record<string, unknown>) => messages);
  const tx = {
    customerOrder: { findFirst: findOrder },
    supportTicket: { create: createTicket, update: updateTicket },
    supportMessage: { create: createMessage },
  };

  const transaction = jest.fn(async (fn: (client: unknown) => Promise<unknown>) => fn(tx));
  const lockById = jest.fn(async () => locked);
  const recordInTransaction = jest.fn(async () => undefined);
  const getById = jest.fn(async () => {
    if (ticket === null) throw new NotFoundError('Support ticket not found.');
    return ticket;
  });
  const list = jest.fn(async () => ({ data: [], meta: {} }));

  const prisma = { supportMessage: { findMany: findMessages } } as unknown as ConstructorParameters<
    typeof SupportConversationService
  >[0];
  const uow = { transaction, lockById } as unknown as ConstructorParameters<
    typeof SupportConversationService
  >[1];
  const audit = { recordInTransaction } as unknown as ConstructorParameters<
    typeof SupportConversationService
  >[2];
  const tickets = { getById, list } as unknown as ConstructorParameters<
    typeof SupportConversationService
  >[3];

  return {
    service: new SupportConversationService(prisma, uow, audit, tickets),
    transaction,
    lockById,
    createTicket,
    updateTicket,
    createMessage,
    findOrder,
    findMessages,
    recordInTransaction,
    list,
  };
}

describe('SupportConversationService — raise', () => {
  it('rejects an order that is not the caller organisation order', async () => {
    const { service, createTicket } = makeService({ order: null });

    await expect(
      service.raise(TENANT, ORG, ACTOR, { subject: 'Short delivery', orderId: 'order-1' }),
    ).rejects.toBeInstanceOf(NotFoundError);
    expect(createTicket).not.toHaveBeenCalled();
  });

  it('creates an OPEN ticket with a generated number and audits it', async () => {
    const { service, createTicket, recordInTransaction } = makeService();

    const result = await service.raise(TENANT, ORG, ACTOR, {
      subject: ' Short delivery ',
      category: 'DELIVERY',
      priority: 'HIGH',
    });

    const data = (createTicket.mock.calls[0]?.[0] as { data: Record<string, unknown> }).data;
    expect(data).toMatchObject({
      tenantId: TENANT,
      organisationId: ORG,
      subject: 'Short delivery',
      category: 'DELIVERY',
      priority: 'HIGH',
      status: 'OPEN',
      raisedBy: ACTOR,
    });
    expect(data.ticketNo).toMatch(/^TKT-[0-9A-F]{8}$/);
    expect(recordInTransaction).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ action: 'support.ticket.raised', entityId: TICKET }),
    );
    expect(result).toBe(TICKET_SUMMARY);
  });
});

describe('SupportConversationService — reading', () => {
  it('forces the caller organisation on the buyer list', async () => {
    const { service, list } = makeService();

    await service.listMine(TENANT, ORG, { status: 'OPEN', page: 2, pageSize: 10 });

    expect(list).toHaveBeenCalledWith(TENANT, {
      status: 'OPEN',
      page: 2,
      pageSize: 10,
      organisationId: ORG,
    });
  });

  it('returns 404 for another organisation ticket', async () => {
    const { service } = makeService({
      ticket: { ...TICKET_SUMMARY, organisationId: OTHER_ORG },
    });

    await expect(service.buyerThread(TENANT, ORG, TICKET)).rejects.toBeInstanceOf(NotFoundError);
  });

  it('excludes internal notes from the buyer thread at the query', async () => {
    const { service, findMessages } = makeService();

    await service.buyerThread(TENANT, ORG, TICKET);

    expect(findMessages.mock.calls[0]?.[0]?.where).toMatchObject({
      tenantId: TENANT,
      ticketId: TICKET,
      isInternal: false,
    });
  });

  it('does not filter internal notes for staff', async () => {
    const { service, findMessages } = makeService();

    await service.staffThread(TENANT, TICKET);

    expect(findMessages.mock.calls[0]?.[0]?.where).not.toHaveProperty('isInternal');
  });
});

describe('SupportConversationService — replies', () => {
  it('treats another organisation ticket as not found', async () => {
    const { service, createMessage } = makeService({
      locked: { status: 'OPEN', organisation_id: OTHER_ORG },
    });

    await expect(
      service.addBuyerMessage(TENANT, ORG, TICKET, ACTOR, { body: 'Hello' }),
    ).rejects.toBeInstanceOf(NotFoundError);
    expect(createMessage).not.toHaveBeenCalled();
  });

  it('refuses a reply on a closed ticket', async () => {
    const { service, createMessage } = makeService({
      locked: { status: 'CLOSED', organisation_id: ORG },
    });

    await expect(
      service.addBuyerMessage(TENANT, ORG, TICKET, ACTOR, { body: 'Hello' }),
    ).rejects.toBeInstanceOf(BusinessRuleViolationError);
    expect(createMessage).not.toHaveBeenCalled();
  });

  it('reopens a resolved ticket and records the customer message', async () => {
    const { service, updateTicket, createMessage, recordInTransaction } = makeService({
      locked: { status: 'RESOLVED', organisation_id: ORG },
    });

    await service.addBuyerMessage(TENANT, ORG, TICKET, ACTOR, { body: 'Still broken' });

    expect(updateTicket).toHaveBeenCalledWith({
      where: { id: TICKET },
      data: { status: 'OPEN', resolvedAt: null },
    });
    expect(createMessage).toHaveBeenCalledWith({
      data: {
        tenantId: TENANT,
        ticketId: TICKET,
        authorId: ACTOR,
        authorType: 'CUSTOMER',
        body: 'Still broken',
        isInternal: false,
      },
    });
    expect(recordInTransaction).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ metadata: { authorType: 'CUSTOMER', reopened: true } }),
    );
  });

  it('records a staff message and its internal flag', async () => {
    const { service, createMessage, recordInTransaction } = makeService();

    await service.addStaffMessage(TENANT, TICKET, ACTOR, { body: 'Internal note', internal: true });

    expect(createMessage).toHaveBeenCalledWith({
      data: {
        tenantId: TENANT,
        ticketId: TICKET,
        authorId: ACTOR,
        authorType: 'STAFF',
        body: 'Internal note',
        isInternal: true,
      },
    });
    expect(recordInTransaction).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ metadata: { authorType: 'STAFF', internal: true } }),
    );
  });
});
