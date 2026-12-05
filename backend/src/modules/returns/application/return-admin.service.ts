import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';

import type { ReturnRequestDetail, ReturnRequestSummary, ReturnStatus } from '@medichain/shared-types';

import {
  BusinessRuleViolationError,
  ConflictError,
  NotFoundError,
  ValidationFailedError,
} from '../../../common/exceptions/domain.exception';
import { TransactionClient, UnitOfWork } from '../../../database/unit-of-work';
import { buildInvoice, fiscalYearFor, formatInvoiceNumber } from '../../invoicing';
import { Money } from '../../pricing';
import { AuditService } from '../../audit';
import type { CreditNoteReturnDto, ReceiveReturnDto } from '../api/dto/return-write.dto';
import { ReturnQueryService } from './return-query.service';

/**
 * Return-request writes (B2): decision, receipt and credit.
 *
 * ## The state machine
 *
 * `REQUESTED → APPROVED | REJECTED` (a decision), `APPROVED → RECEIVED` (the
 * goods came back), `RECEIVED → CREDITED` (a credit note was issued). Every
 * transition locks the `return_request` row first, so two reviewers or two
 * warehouse operators acting at once cannot both read the same predecessor and
 * both write — the loser re-reads the winner's status and gets a 409.
 *
 * ## Why receipt is separate from the decision
 *
 * Approving accepts the claim; receiving confirms the goods physically arrived.
 * Stock may only move on the second, and the warehouse is chosen then, because
 * the buyer does not know the seller's warehouse layout.
 *
 * ## Why the credit note is computed from the return lines
 *
 * The lines snapshot the net taxable value and GST rate taken from the same
 * priced order the invoice was built from, so the credit cannot drift with a
 * later price change. The credit note is a tax document built by the same pure
 * `buildInvoice` used for invoices, with its own gapless `CN` series, and no
 * second note can be issued for one return.
 *
 * ## What this deliberately does not do
 *
 * It does not touch the order status or the credit exposure. A partial return
 * would mislabel the whole order, and `Organisation.currentExposure` is not yet
 * maintained by any flow — posting a credit against it here would make it drift
 * in the other direction. Both are Phase 3 integration points.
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

  /**
   * Receives the approved goods into a warehouse.
   *
   * For every line it appends the quantity to `warehouse_stock` under a row
   * lock and writes a `RETURN` entry to the stock ledger in the same
   * transaction. The stock row is created if the product has never been stocked
   * in that warehouse, so a first-ever return is not rejected for a missing row.
   */
  async receive(
    tenantId: string,
    returnId: string,
    actorId: string,
    dto: ReceiveReturnDto,
  ): Promise<ReturnRequestDetail> {
    await this.uow.transaction(async (tx) => {
      const locked = await this.uow.lockById<{ status: ReturnStatus }>(
        tx,
        'return_request',
        returnId,
        tenantId,
      );
      if (locked === null) throw new NotFoundError('Return request not found.');

      if (locked.status !== 'APPROVED') {
        throw new ConflictError(
          `Only an approved return can be received; this one is ${locked.status}.`,
        );
      }

      const requestLines = await tx.returnRequestLine.findMany({
        where: { returnRequestId: returnId },
        select: {
          id: true,
          productId: true,
          quantity: true,
          receiveQuantity: true,
        },
        orderBy: { lineNo: 'asc' },
      });
      if (requestLines.length === 0) {
        throw new BusinessRuleViolationError(
          'This return has no lines, so there is nothing to receive.',
        );
      }

      // Build a map of productId -> receiveQuantity from the DTO, if provided.
      // If a product is not in the map, the full requested quantity is received.
      const receiveMap = new Map<string, Prisma.Decimal>();
      if (dto.lines && dto.lines.length > 0) {
        for (const dtoLine of dto.lines) {
          const qty = new Prisma.Decimal(dtoLine.receiveQuantity);
          if (qty.lessThanOrEqualTo(0)) {
            throw new ValidationFailedError(
              `Receive quantity must be greater than zero for product ${dtoLine.productId}.`,
            );
          }
          receiveMap.set(dtoLine.productId, qty);
        }
      }

      for (const line of requestLines) {
        const receiveQty = receiveMap.get(line.productId) ?? line.quantity;

        // `skipDuplicates` makes the create race-safe for two different returns
        // of the same product arriving at once; the row lock below serialises
        // the increment itself.
        await tx.warehouseStock.createMany({
          data: [
            {
              tenantId,
              productId: line.productId,
              warehouseId: dto.warehouseId,
              quantity: new Prisma.Decimal(0),
              reserved: new Prisma.Decimal(0),
            },
          ],
          skipDuplicates: true,
        });

        const stock = await tx.warehouseStock.findFirst({
          where: { productId: line.productId, warehouseId: dto.warehouseId },
          select: { id: true },
        });
        if (stock === null) throw new NotFoundError('Warehouse stock row not found.');

        const row = await this.uow.lockById<{ quantity: string }>(
          tx,
          'warehouse_stock',
          stock.id,
          tenantId,
        );
        if (row === null) throw new NotFoundError('Warehouse stock row not found.');

        const balanceAfter = new Prisma.Decimal(row.quantity).plus(receiveQty);
        await tx.warehouseStock.updateMany({
          where: { id: stock.id },
          data: { quantity: balanceAfter },
        });

        await tx.stockLedgerEntry.create({
          data: {
            tenantId,
            productId: line.productId,
            warehouseId: dto.warehouseId,
            movementType: 'RETURN',
            quantity: receiveQty,
            balanceAfter,
            referenceType: 'RETURN',
            referenceId: returnId,
            actorId,
          },
        });
      }

      await tx.returnRequest.updateMany({
        where: { id: returnId },
        data: {
          status: 'RECEIVED',
          receivedAt: new Date(),
          receivedBy: actorId,
          receivedWarehouseId: dto.warehouseId,
        },
      });

      await this.audit.recordInTransaction(tx, {
        tenantId,
        action: 'return.received',
        entity: 'ReturnRequest',
        entityId: returnId,
        actorId,
        changes: { status: { from: locked.status, to: 'RECEIVED' } },
        metadata: { warehouseId: dto.warehouseId, lineCount: requestLines.length },
      });
    });

    return this.returns.getDetail(tenantId, returnId);
  }

  /**
   * Issues the GST credit note for a received return.
   *
   * Reuses the invoice builder so the tax split matches the original invoice to
   * the paisa, and allocates a number from the separate `CN` series inside the
   * same transaction. One credit note per return is enforced by a unique column
   * as well as the status check, so even a direct retry cannot issue twice.
   */
  async issueCreditNote(
    tenantId: string,
    returnId: string,
    actorId: string,
    dto: CreditNoteReturnDto,
  ): Promise<ReturnRequestDetail> {
    await this.uow.transaction(async (tx) => {
      const locked = await this.uow.lockById<{
        status: ReturnStatus;
        organisation_id: string;
        invoice_id: string | null;
        reason: string;
      }>(tx, 'return_request', returnId, tenantId);
      if (locked === null) throw new NotFoundError('Return request not found.');

      if (locked.status !== 'RECEIVED') {
        throw new ConflictError(
          `Only a received return can be credited; this one is ${locked.status}.`,
        );
      }

      const existing = await tx.creditNote.findFirst({
        where: { returnRequestId: returnId },
        select: { creditNoteNumber: true },
      });
      if (existing !== null) {
        throw new ConflictError(
          `A credit note (${existing.creditNoteNumber}) has already been issued for this return.`,
        );
      }

      const lines = await tx.returnRequestLine.findMany({
        where: { returnRequestId: returnId },
        orderBy: { lineNo: 'asc' },
        select: {
          productId: true,
          hsnCode: true,
          taxRate: true,
          quantity: true,
          taxableValue: true,
          description: true,
        },
      });
      if (lines.length === 0) {
        throw new BusinessRuleViolationError(
          'This return has no lines, so there is nothing to credit.',
        );
      }

      const [supplier, customer] = await Promise.all([
        tx.tenant.findFirst({
          where: { id: tenantId },
          select: { stateCode: true, currency: true },
        }),
        tx.organisation.findFirst({
          where: { id: locked.organisation_id },
          select: { stateCode: true },
        }),
      ]);
      if (!supplier?.stateCode) {
        throw new BusinessRuleViolationError(
          'The tenant has no state code configured. Set it before issuing credit notes.',
        );
      }
      if (!customer?.stateCode) {
        throw new BusinessRuleViolationError(
          'The buying organisation has no state code. Set it before issuing credit notes.',
        );
      }

      const draft = buildInvoice({
        supplierStateCode: supplier.stateCode,
        customerStateCode: customer.stateCode,
        roundToWholeRupee: dto.roundToWholeRupee ?? true,
        lines: lines.map((line) => ({
          productId: line.productId,
          hsnCode: line.hsnCode,
          taxRatePercent: line.taxRate.toString(),
          taxableValue: new Money(line.taxableValue.toString()),
          quantity: line.quantity.toString(),
          ...(line.description === null ? {} : { description: line.description }),
        })),
      });

      const noteDate = new Date();
      const fiscalYear = fiscalYearFor(noteDate);
      const sequence = await this.allocateCreditNoteNumber(tx, tenantId, fiscalYear);
      const creditNoteNumber = formatInvoiceNumber(sequence, fiscalYear, 'CN');

      const created = await tx.creditNote.create({
        data: {
          tenantId,
          organisationId: locked.organisation_id,
          invoiceId: locked.invoice_id,
          returnRequestId: returnId,
          creditNoteNumber,
          noteDate,
          fiscalYear,
          gstType: draft.gstType,
          supplierStateCode: supplier.stateCode,
          customerStateCode: customer.stateCode,
          taxableAmount: new Prisma.Decimal(draft.totals.taxableTotal),
          cgst: new Prisma.Decimal(draft.totals.cgstTotal),
          sgst: new Prisma.Decimal(draft.totals.sgstTotal),
          igst: new Prisma.Decimal(draft.totals.igstTotal),
          totalTax: new Prisma.Decimal(draft.totals.totalTax),
          roundOff: new Prisma.Decimal(draft.totals.roundOff),
          total: new Prisma.Decimal(draft.totals.grandTotal),
          currency: supplier.currency,
          status: 'ISSUED',
          reason: locked.reason,
        },
        select: { id: true },
      });

      // Reduce the buying organisation's current exposure by the credit note total.
      // Lock the organisation row so two concurrent credit notes for different
      // returns on the same buyer cannot read the same exposure and lose a decrement.
      const creditNoteTotal = draft.totals.grandTotal.toString();
      const organisation = await this.uow.lockById<{ current_exposure: string | number }>(
        tx,
        'organisation',
        locked.organisation_id,
        tenantId,
      );
      if (organisation === null) throw new NotFoundError('Organisation not found.');
      const newExposure = Math.max(
        0,
        Number(organisation.current_exposure) - Number(creditNoteTotal),
      ).toString();
      await tx.organisation.updateMany({
        where: { id: locked.organisation_id, tenantId },
        data: { currentExposure: newExposure },
      });

      await tx.creditNoteLine.createMany({
        data: draft.lines.map((line, index) => ({
          tenantId,
          creditNoteId: created.id,
          productId: line.productId,
          lineNo: index + 1,
          hsnCode: line.hsnCode,
          taxRate: new Prisma.Decimal(line.taxRatePercent),
          quantity: new Prisma.Decimal(line.quantity),
          taxableValue: new Prisma.Decimal(line.taxableValue),
          cgst: new Prisma.Decimal(line.cgst),
          sgst: new Prisma.Decimal(line.sgst),
          igst: new Prisma.Decimal(line.igst),
          lineTotal: new Prisma.Decimal(line.lineTotal),
          ...(line.description === undefined ? {} : { description: line.description }),
        })),
      });

      await tx.returnRequest.updateMany({
        where: { id: returnId },
        data: { status: 'CREDITED', creditedAt: noteDate, creditedBy: actorId },
      });

      await this.audit.recordInTransaction(tx, {
        tenantId,
        action: 'return.credited',
        entity: 'ReturnRequest',
        entityId: returnId,
        actorId,
        changes: { status: { from: locked.status, to: 'CREDITED' } },
        metadata: {
          creditNoteId: created.id,
          creditNoteNumber,
          total: draft.totals.grandTotal,
        },
      });
    });

    return this.returns.getDetail(tenantId, returnId);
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

  /** Atomic `UPDATE … RETURNING`, mirroring the invoice-number allocator. */
  private async allocateCreditNoteNumber(
    tx: TransactionClient,
    tenantId: string,
    fiscalYear: string,
  ): Promise<number> {
    await tx.$executeRawUnsafe(
      `INSERT INTO "credit_note_sequence" ("id", "tenant_id", "fiscal_year", "last_number")
       VALUES (gen_random_uuid(), $1::uuid, $2, 0)
       ON CONFLICT ("tenant_id", "fiscal_year") DO NOTHING`,
      tenantId,
      fiscalYear,
    );

    const rows = await tx.$queryRawUnsafe<{ last_number: number }[]>(
      `UPDATE "credit_note_sequence" SET "last_number" = "last_number" + 1
       WHERE "tenant_id" = $1::uuid AND "fiscal_year" = $2
       RETURNING "last_number"`,
      tenantId,
      fiscalYear,
    );

    const sequence = rows[0]?.last_number;
    if (sequence === undefined) {
      throw new BusinessRuleViolationError('Could not allocate a credit-note number.');
    }
    return sequence;
  }
}
