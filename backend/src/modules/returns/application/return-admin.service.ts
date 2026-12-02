import { Injectable } from '@nestjs/common';

import type { ReturnRequestSummary, ReturnStatus } from '@medichain/shared-types';

import {
  ConflictError,
  NotFoundError,
  ValidationFailedError,
} from '../../../common/exceptions/domain.exception';
import { UnitOfWork } from '../../../database/unit-of-work';
import { AuditService } from '../../audit';
import { ReturnQueryService } from './return-query.service';

/**
 * Return-request decisions (B2).
 *
 * ## Why this slice stops at the decision
 *
 * Approving or rejecting a return changes only its own status, and that is a
 * complete, auditable unit of work.
 *
 * Receiving the goods and crediting the buyer are **not** here, deliberately.
 * The `return_request` table carries no lines and no quantities, so "receive"
 * would have to guess what came back, and "credit" would have to guess how much
 * money to move. Doing either without a line-level return model would corrupt
 * the stock ledger or the buyer's balance — exactly the class of defect the
 * money-path rules exist to prevent. That is a separate slice: add return lines
 * (product, batch, quantity, price), then receive through the stock ledger and
 * credit through a credit note.
 *
 * ## Why the row is locked
 *
 * Two reviewers acting at once would otherwise both read `REQUESTED` and both
 * decide. `FOR UPDATE` serialises them; the loser reads the winning decision and
 * is rejected with a conflict rather than silently overwriting it.
 */
@Injectable()
export class ReturnAdminService {
  constructor(
    private readonly uow: UnitOfWork,
    private readonly audit: AuditService,
    private readonly returns: ReturnQueryService,
  ) {}

  async approve(
    tenantId: string,
    returnId: string,
    reason: string | undefined,
    actorId: string,
  ): Promise<ReturnRequestSummary> {
    return this.decide(tenantId, returnId, 'APPROVED', reason, actorId);
  }

  async reject(
    tenantId: string,
    returnId: string,
    reason: string,
    actorId: string,
  ): Promise<ReturnRequestSummary> {
    if (reason.trim() === '') {
      throw new ValidationFailedError('A rejection requires a reason.');
    }
    return this.decide(tenantId, returnId, 'REJECTED', reason, actorId);
  }

  private async decide(
    tenantId: string,
    returnId: string,
    decision: Extract<ReturnStatus, 'APPROVED' | 'REJECTED'>,
    reason: string | undefined,
    actorId: string,
  ): Promise<ReturnRequestSummary> {
    await this.uow.transaction(async (tx) => {
      const locked = await this.uow.lockById<{ status: ReturnStatus }>(
        tx,
        'return_request',
        returnId,
        tenantId,
      );
      if (locked === null) throw new NotFoundError('Return request not found.');

      if (locked.status !== 'REQUESTED') {
        throw new ConflictError(`A return in ${locked.status} has already been decided.`);
      }

      const trimmed = reason?.trim() ?? '';

      await tx.returnRequest.update({
        where: { id: returnId },
        data: {
          status: decision,
          decidedAt: new Date(),
          decidedBy: actorId,
          decisionReason: trimmed === '' ? null : trimmed,
        },
      });

      await this.audit.recordInTransaction(tx, {
        tenantId,
        action: decision === 'APPROVED' ? 'return.request.approved' : 'return.request.rejected',
        entity: 'ReturnRequest',
        entityId: returnId,
        changes: { status: { from: locked.status, to: decision } },
        ...(trimmed === '' ? {} : { metadata: { reason: trimmed } }),
      });
    });

    return this.returns.getById(tenantId, returnId);
  }
}
