import { Inject, Injectable } from '@nestjs/common';

import type { ShipmentPage, ShipmentStatus, ShipmentSummary } from '@medichain/shared-types';

import { NotFoundError } from '../../../common/exceptions/domain.exception';
import { buildOffsetMeta, resolveOffset } from '../../../common/utils/pagination.util';
import { ExtendedPrismaClient, PRISMA_EXTENDED } from '../../../database/prisma.service';
import type { ListShipmentsQuery } from '../api/dto/shipment.dto';

/** Shared by the list and the post-write read so the two cannot drift. */
const SHIPMENT_SUMMARY_SELECT = {
  id: true,
  tenantId: true,
  organisationId: true,
  orderId: true,
  shipmentNo: true,
  transporterName: true,
  trackingNumber: true,
  status: true,
  failureReason: true,
  expectedDeliveryAt: true,
  dispatchedAt: true,
  deliveredAt: true,
  notes: true,
  createdAt: true,
} as const;

interface ShipmentRow {
  readonly id: string;
  readonly tenantId: string;
  readonly organisationId: string;
  readonly orderId: string | null;
  readonly shipmentNo: string;
  readonly transporterName: string | null;
  readonly trackingNumber: string | null;
  readonly status: ShipmentStatus;
  readonly failureReason: string | null;
  readonly expectedDeliveryAt: Date | null;
  readonly dispatchedAt: Date | null;
  readonly deliveredAt: Date | null;
  readonly notes: string | null;
  readonly createdAt: Date;
}

/**
 * Read-only shipment viewer (B2).
 *
 * The tenant is filtered twice, as in the other readers. The `Shipment` model is
 * tenant-scoped in the extension, and the explicit `tenantId` here is defence in
 * depth. There is no create/dispatch/deliver method: those change stock and
 * order status, so they belong to an audited write slice.
 */
@Injectable()
export class ShipmentQueryService {
  constructor(@Inject(PRISMA_EXTENDED) private readonly prisma: ExtendedPrismaClient) {}

  async list(tenantId: string, query: ListShipmentsQuery): Promise<ShipmentPage> {
    const resolved = resolveOffset(query.page, query.pageSize);
    const trackingNumber = query.trackingNumber?.trim() ?? '';

    const where = {
      tenantId,
      ...(query.status !== undefined ? { status: query.status as never } : {}),
      ...(query.organisationId !== undefined ? { organisationId: query.organisationId } : {}),
      ...(query.orderId !== undefined ? { orderId: query.orderId } : {}),
      ...(trackingNumber !== ''
        ? { trackingNumber: { contains: trackingNumber, mode: 'insensitive' as const } }
        : {}),
    };

    const [rows, total] = await Promise.all([
      this.prisma.shipment.findMany({
        where,
        select: SHIPMENT_SUMMARY_SELECT,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: resolved.skip,
        take: resolved.take,
      }),
      this.prisma.shipment.count({ where }),
    ]);

    return {
      data: (rows as unknown as readonly ShipmentRow[]).map(toSummary),
      meta: buildOffsetMeta(total, resolved),
    };
  }

  /** Reads one shipment after a write, using the same projection as the list. */
  async getById(tenantId: string, id: string): Promise<ShipmentSummary> {
    const row = await this.prisma.shipment.findFirst({
      where: { id, tenantId },
      select: SHIPMENT_SUMMARY_SELECT,
    });

    if (row === null) throw new NotFoundError('Shipment not found.');
    return toSummary(row as unknown as ShipmentRow);
  }
}

function toSummary(row: ShipmentRow): ShipmentSummary {
  return {
    id: row.id,
    tenantId: row.tenantId,
    organisationId: row.organisationId,
    orderId: row.orderId,
    shipmentNo: row.shipmentNo,
    transporterName: row.transporterName,
    trackingNumber: row.trackingNumber,
    status: row.status,
    failureReason: row.failureReason,
    expectedDeliveryAt:
      row.expectedDeliveryAt === null ? null : row.expectedDeliveryAt.toISOString(),
    dispatchedAt: row.dispatchedAt === null ? null : row.dispatchedAt.toISOString(),
    deliveredAt: row.deliveredAt === null ? null : row.deliveredAt.toISOString(),
    notes: row.notes,
    createdAt: row.createdAt.toISOString(),
  };
}
