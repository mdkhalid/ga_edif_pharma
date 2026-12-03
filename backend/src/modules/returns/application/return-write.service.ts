import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';

import type { ReturnRequestDetail } from '@medichain/shared-types';

import {
  BusinessRuleViolationError,
  NotFoundError,
  ValidationFailedError,
} from '../../../common/exceptions/domain.exception';
import { UnitOfWork } from '../../../database/unit-of-work';
import { distributeDiscount } from '../../invoicing';
import { Money, ZERO } from '../../pricing';
import { AuditService } from '../../audit';
import type { RaiseReturnDto } from '../api/dto/return-write.dto';
import { ReturnQueryService } from './return-query.service';

/**
 * Raising a return (B2).
 *
 * ## Why the line snapshots the money
 *
 * A return is raised now and credited later, possibly days later. The line
 * therefore stores the net taxable value and GST rate **as priced at raise
 * time**, computed the same way the invoice builder computes them: the order's
 * line totals, with the order-level discount spread pro-rata. A credit note that
 * re-read the product or the order would silently pick up a price or tax change
 * between the two events and credit an amount the buyer was never invoiced.
 *
 * ## Why the returned quantity is capped
 *
 * The quantity is checked against what is still returnable on the order:
 * the ordered quantity minus the quantities already on returns that are
 * neither rejected nor cancelled. Without that check a buyer could raise the
 * same five units twice and be credited twice.
 *
 * ## What this deliberately does not do
 *
 * It does not move the order to `RETURN_REQUESTED`. A partial return would then
 * mislabel the whole order, and order-status propagation from returns is a
 * separate rule that needs a decision on partial shipments. The return carries
 * its own audited state machine instead.
 */
@Injectable()
export class ReturnWriteService {
  constructor(
    private readonly uow: UnitOfWork,
    private readonly audit: AuditService,
    private readonly returns: ReturnQueryService,
  ) {}

  async raise(
    tenantId: string,
    organisationId: string | null,
    actorId: string,
    dto: RaiseReturnDto,
  ): Promise<ReturnRequestDetail> {
    if (organisationId === null || organisationId.trim() === '') {
      throw new ValidationFailedError('A return must be raised by a buyer organisation.');
    }

    const reason = dto.reason.trim();
    if (reason === '') throw new ValidationFailedError('A return requires a reason.');

    const notes = dto.notes?.trim() ?? '';

    const returnId = await this.uow.transaction(async (tx) => {
      const order = await tx.customerOrder.findFirst({
        where: { id: dto.orderId, organisationId },
        include: {
          orderItems: {
            include: {
              product: { select: { id: true, name: true, hsnCode: true, gstRate: true } },
            },
          },
        },
      });
      if (order === null) throw new NotFoundError('Order not found.');
      if (order.status !== 'DELIVERED') {
        throw new BusinessRuleViolationError('Only a delivered order can be returned.');
      }
      if (order.orderItems.length === 0) {
        throw new BusinessRuleViolationError('The order has no lines to return.');
      }

      const previous = await tx.returnRequest.findMany({
        where: { orderId: order.id, status: { notIn: ['REJECTED', 'CANCELLED'] } },
        select: { lines: { select: { productId: true, quantity: true } } },
      });

      const alreadyReturned = new Map<string, Prisma.Decimal>();
      for (const request of previous) {
        for (const line of request.lines) {
          alreadyReturned.set(
            line.productId,
            (alreadyReturned.get(line.productId) ?? new Prisma.Decimal(0)).plus(line.quantity),
          );
        }
      }

      // Net taxable value per order line, with the order discount distributed
      // exactly as the invoice builder distributes it. The returned line's share
      // is this value scaled by the returned fraction of the ordered quantity.
      const rawTaxables = order.orderItems.map((item) =>
        new Money(item.price.toString()).times(item.quantity.toString()).round(),
      );
      const netTaxables = distributeDiscount(rawTaxables, new Money(order.discount.toString()));
      const netByProduct = new Map(
        order.orderItems.map((item, index) => [item.productId, netTaxables[index] ?? ZERO]),
      );
      const items = new Map(order.orderItems.map((item) => [item.productId, item]));

      const invoice = await tx.invoice.findFirst({
        where: { orderId: order.id, status: { not: 'CANCELLED' } },
        select: {
          id: true,
          lines: {
            select: { productId: true, taxRate: true, hsnCode: true, description: true },
          },
        },
        orderBy: { invoiceDate: 'desc' },
      });

      // Prefer the invoice line's snapshot: the product's GST rate or HSN may
      // have changed since the invoice was issued, and the credit must match the
      // document the buyer actually received.
      const invoiceLineByProduct = new Map(
        (invoice?.lines ?? []).map((line) => [line.productId, line]),
      );

      const seen = new Set<string>();
      const lineData = dto.lines.map((input, index) => {
        if (seen.has(input.productId)) {
          throw new ValidationFailedError('A product may appear only once in a return.');
        }
        seen.add(input.productId);

        const item = items.get(input.productId);
        if (item === undefined) {
          throw new ValidationFailedError('A returned product is not on this order.');
        }

        const quantity = new Prisma.Decimal(input.quantity);
        if (quantity.lessThanOrEqualTo(0)) {
          throw new ValidationFailedError('A returned quantity must be greater than zero.');
        }

        const already = alreadyReturned.get(input.productId) ?? new Prisma.Decimal(0);
        const returnable = item.quantity.minus(already);
        if (quantity.greaterThan(returnable)) {
          throw new ValidationFailedError(
            `Only ${returnable.toString()} of ${item.product.name} can still be returned.`,
          );
        }

        const invoiced = invoiceLineByProduct.get(input.productId);
        const hsnCode = invoiced?.hsnCode ?? item.product.hsnCode;
        const taxRate = invoiced?.taxRate ?? item.product.gstRate;
        const description = invoiced?.description ?? item.product.name;

        if (hsnCode === null || taxRate === null) {
          throw new BusinessRuleViolationError(
            `Product ${item.product.name} has no HSN code or GST rate; a credit note cannot be issued for it.`,
          );
        }

        const net = netByProduct.get(input.productId) ?? ZERO;
        const unitNet = item.quantity.isZero() ? ZERO : net.dividedBy(item.quantity.toString());
        const taxable = unitNet.times(quantity.toString()).round();

        return {
          tenantId,
          lineNo: index + 1,
          productId: input.productId,
          quantity,
          unitPrice: item.price,
          taxableValue: new Prisma.Decimal(taxable.toString()),
          taxRate,
          hsnCode,
          description,
        };
      });

      const created = await tx.returnRequest.create({
        data: {
          tenantId,
          organisationId,
          orderId: order.id,
          invoiceId: invoice?.id ?? null,
          reason,
          status: 'REQUESTED',
          notes: notes === '' ? null : notes,
          lines: { create: lineData },
        },
        select: { id: true },
      });

      await this.audit.recordInTransaction(tx, {
        tenantId,
        action: 'return.request.raised',
        entity: 'ReturnRequest',
        entityId: created.id,
        actorId,
        metadata: { orderId: order.id, lineCount: lineData.length },
      });

      return created.id;
    });

    return this.returns.getDetail(tenantId, returnId);
  }
}
