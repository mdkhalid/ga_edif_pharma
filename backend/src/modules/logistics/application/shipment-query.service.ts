import { Inject, Injectable } from '@nestjs/common';

import type {
  ShipmentLineSummary,
  ShipmentPage,
  ShipmentStatus,
  ShipmentSummary,
} from '@medichain/shared-types';

import { NotFoundError } from '../../../common/exceptions/domain.exception';
import { buildOffsetMeta, resolveOffset } from '../../../common/utils/pagination.util';
import { ExtendedPrismaClient, PRISMA_EXTENDED } from '../../../database/prisma.service';
import type { ListMyShipmentsQuery, ListShipmentsQuery } from '../api/dto/shipment.dto';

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
  warehouseId: true,
  failureReason: true,
  expectedDeliveryAt: true,
  dispatchedAt: true,
  deliveredAt: true,
  ewbNumber: true,
  ewbGeneratedAt: true,
  ewbValidUntil: true,
  podReceivedBy: true,
  podSignedAt: true,
  podNotes: true,
  notes: true,
  createdAt: true,
  lines: {
    select: {
      id: true,
      lineNo: true,
      productId: true,
      quantity: true,
      product: { select: { name: true } },
    },
    orderBy: { lineNo: 'asc' as const },
  },
} as const;

/** The filters both the admin and the buyer list share. */
interface ShipmentListFilters {
  readonly status?: string;
  readonly orderId?: string;
  readonly trackingNumber?: string;
  readonly page?: number;
  readonly pageSize?: number;
}

interface ShipmentRow {
  readonly id: string;
  readonly tenantId: string;
  readonly organisationId: string;
  readonly orderId: string | null;
  readonly shipmentNo: string;
  readonly transporterName: string | null;
  readonly trackingNumber: string | null;
  readonly status: ShipmentStatus;
  readonly warehouseId: string | null;
  readonly failureReason: string | null;
  readonly expectedDeliveryAt: Date | null;
  readonly dispatchedAt: Date | null;
  readonly deliveredAt: Date | null;
  readonly ewbNumber: string | null;
  readonly ewbGeneratedAt: Date | null;
  readonly ewbValidUntil: Date | null;
  readonly podReceivedBy: string | null;
  readonly podSignedAt: Date | null;
  readonly podNotes: string | null;
  readonly notes: string | null;
  readonly createdAt: Date;
  readonly lines: readonly ShipmentLineRow[];
}

interface ShipmentLineRow {
  readonly id: string;
  readonly lineNo: number;
  readonly productId: string;
  readonly quantity: { toString(): string };
  readonly product: { readonly name: string };
}

/**
 * Read-only shipment viewer (B2 read, Phase 3 buyer read).
 *
 * The tenant is filtered twice, as in the other readers. The `Shipment` model is
 * tenant-scoped in the extension, and the explicit `tenantId` here is defence in
 * depth. There is no create/dispatch/deliver method: those change stock and
 * order status, so they belong to an audited write slice.
 *
 * Both lists use the same projection, so the buyer's e-way bill and POD fields
 * cannot drift from the admin's. The buyer list takes its organisation from the
 * principal — allowing it in the query would turn a tracking page into a
 * cross-organisation reader.
 */
@Injectable()
export class ShipmentQueryService {
  constructor(@Inject(PRISMA_EXTENDED) private readonly prisma: ExtendedPrismaClient) {}

  async list(tenantId: string, query: ListShipmentsQuery): Promise<ShipmentPage> {
    return this.page(tenantId, query, query.organisationId);
  }

  /**
   * Buyer view (Phase 3): the organisation comes from the authenticated
   * principal, never from the query. The admin DTO has an `organisationId`
   * filter; the buyer DTO does not have that field at all, and this method
   * ignores it even if a caller sends one in the body of a request.
   */
  async listMine(
    tenantId: string,
    organisationId: string,
    query: ListMyShipmentsQuery,
  ): Promise<ShipmentPage> {
    return this.page(tenantId, query, organisationId);
  }

  private async page(
    tenantId: string,
    query: ShipmentListFilters,
    organisationId: string | undefined,
  ): Promise<ShipmentPage> {
    const resolved = resolveOffset(query.page, query.pageSize);
    const trackingNumber = query.trackingNumber?.trim() ?? '';

    const where = {
      tenantId,
      ...(query.status !== undefined ? { status: query.status as never } : {}),
      ...(organisationId !== undefined ? { organisationId } : {}),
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
    warehouseId: row.warehouseId,
    failureReason: row.failureReason,
    expectedDeliveryAt:
      row.expectedDeliveryAt === null ? null : row.expectedDeliveryAt.toISOString(),
    dispatchedAt: row.dispatchedAt === null ? null : row.dispatchedAt.toISOString(),
    deliveredAt: row.deliveredAt === null ? null : row.deliveredAt.toISOString(),
    ewbNumber: row.ewbNumber,
    ewbGeneratedAt: row.ewbGeneratedAt === null ? null : row.ewbGeneratedAt.toISOString(),
    ewbValidUntil: row.ewbValidUntil === null ? null : row.ewbValidUntil.toISOString(),
    podReceivedBy: row.podReceivedBy,
    podSignedAt: row.podSignedAt === null ? null : row.podSignedAt.toISOString(),
    podNotes: row.podNotes,
    notes: row.notes,
    lines: row.lines.map(toLine),
    createdAt: row.createdAt.toISOString(),
  };
}

function toLine(row: ShipmentLineRow): ShipmentLineSummary {
  return {
    id: row.id,
    lineNo: row.lineNo,
    productId: row.productId,
    productName: row.product.name,
    quantity: row.quantity.toString(),
  };
}
