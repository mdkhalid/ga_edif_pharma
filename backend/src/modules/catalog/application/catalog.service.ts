import { Inject, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';

import type { ImportProductsResult } from '@medichain/shared-types';

import { ExtendedPrismaClient, PRISMA_EXTENDED } from '../../../database/prisma.service';
import { UnitOfWork } from '../../../database/unit-of-work';
import {
  buildOffsetMeta,
  parseSortExpression,
  resolveOffset,
} from '../../../common/utils/pagination.util';
import { NotFoundError } from '../../../common/exceptions/domain.exception';
import { AuditService } from '../../audit';
import type { CreateProductDto, ListProductsQuery, UpdateProductDto } from '../api/dto/catalog.dto';
import type { ImportProductsDto } from '../api/dto/import-products.dto';
import { parseProductCsv } from './product-import';

/**
 * Product catalogue.
 *
 * Tenant scoping is automatic via the extended Prisma client. Writes are
 * audited inside the same transaction as the change.
 */
@Injectable()
export class CatalogService {
  constructor(
    @Inject(PRISMA_EXTENDED) private readonly prisma: ExtendedPrismaClient,
    private readonly uow: UnitOfWork,
    private readonly audit: AuditService,
  ) {}

  async create(
    tenantId: string,
    dto: CreateProductDto,
    actorId?: string,
  ): Promise<{ id: string }> {
    const product = await this.uow.transaction(async (tx) => {
      if (dto.categoryId !== undefined) {
        const category = await tx.category.findFirst({
          where: { id: dto.categoryId, tenantId },
          select: { id: true },
        });
        if (category === null) throw new NotFoundError('Category not found.');
      }

      const created = await tx.product.create({
        data: {
          tenantId,
          categoryId: dto.categoryId ?? null,
          name: dto.name,
          description: dto.description ?? null,
          schedule: dto.schedule,
          hsnCode: dto.hsnCode ?? null,
          gstRate: dto.gstRate !== undefined ? new Prisma.Decimal(dto.gstRate) : null,
          strength: dto.strength ?? null,
          packSize: dto.packSize ?? 0,
          packUnit: dto.packUnit ?? null,
          price: new Prisma.Decimal(dto.price),
          saltAliases: dto.saltAliases ?? [],
          compositionKey: dto.compositionKey ?? null,
        },
        select: { id: true },
      });

      await this.audit.recordInTransaction(tx, {
        tenantId,
        action: 'catalog.product.created',
        entity: 'Product',
        entityId: created.id,
        actorId: actorId ?? null,
        metadata: { name: dto.name, schedule: dto.schedule },
      });

      return created;
    });

    return { id: product.id };
  }

  /**
   * Validates a CSV and, unless it is a dry run, creates every valid row in one
   * transaction.
   *
   * All-or-nothing on apply: a file with one bad line writes nothing, so an
   * operator fixes the file and retries rather than reconciling a half-imported
   * catalogue. The dry run and the apply share the same parser, so the preview
   * cannot disagree with the write.
   */
  async importProducts(
    tenantId: string,
    dto: ImportProductsDto,
    actorId?: string,
  ): Promise<ImportProductsResult> {
    const parsed = parseProductCsv(dto.csv);
    const dryRun = dto.dryRun ?? false;

    if (dryRun || parsed.errors.length > 0) {
      return {
        dryRun,
        totalRows: parsed.totalRows,
        validRows: parsed.rows.length,
        created: 0,
        errors: parsed.errors,
      };
    }

    if (parsed.rows.length === 0) {
      return {
        dryRun: false,
        totalRows: parsed.totalRows,
        validRows: 0,
        created: 0,
        errors: [
          { row: 0, field: 'csv', message: 'The file has a header but no product rows.' },
        ],
      };
    }

    const created = await this.uow.transaction(async (tx) => {
      const result = await tx.product.createMany({
        data: parsed.rows.map((row) => ({
          tenantId,
          name: row.name,
          schedule: row.schedule,
          price: new Prisma.Decimal(row.price),
          strength: row.strength ?? null,
          packSize: row.packSize ?? 0,
          packUnit: row.packUnit ?? null,
          hsnCode: row.hsnCode ?? null,
          gstRate: row.gstRate === undefined ? null : new Prisma.Decimal(row.gstRate),
          compositionKey: row.compositionKey ?? null,
          saltAliases: row.saltAliases ?? [],
        })),
      });

      await this.audit.recordInTransaction(tx, {
        tenantId,
        action: 'catalog.product.imported',
        entity: 'Product',
        actorId: actorId ?? null,
        metadata: { count: result.count },
      });

      return result.count;
    });

    return {
      dryRun: false,
      totalRows: parsed.totalRows,
      validRows: parsed.rows.length,
      created,
      errors: [],
    };
  }

  async list(query: ListProductsQuery): Promise<{
    data: Array<{
      id: string;
      name: string;
      schedule: string;
      price: string;
      status: string;
      categoryId: string | null;
    }>;
    meta: { page: number; pageSize: number; total: number; totalPages: number; hasNext: boolean; hasPrev: boolean };
  }> {
    const resolved = resolveOffset(query.page, query.pageSize);
    const sort = parseSortExpression(query.sort, ['name', 'price', 'createdAt'] as const, [
      { field: 'createdAt', direction: 'desc' },
    ]);

    const where: Prisma.ProductWhereInput = {
      ...(query.schedule ? { schedule: query.schedule } : {}),
      ...(query.categoryId ? { categoryId: query.categoryId } : {}),
      ...(query.search
        ? { name: { contains: query.search, mode: 'insensitive' } }
        : {}),
    };

    const orderBy = sort.map((s) => ({ [s.field]: s.direction }));

    const [rows, total] = await Promise.all([
      this.prisma.product.findMany({
        where,
        select: { id: true, name: true, schedule: true, price: true, status: true, categoryId: true },
        orderBy,
        skip: resolved.skip,
        take: resolved.take,
      }),
      this.prisma.product.count({ where }),
    ]);

    return {
      data: rows.map((r) => ({
        id: r.id,
        name: r.name,
        schedule: r.schedule,
        price: r.price.toString(),
        status: r.status,
        categoryId: r.categoryId,
      })),
      meta: buildOffsetMeta(total, resolved),
    };
  }

  async getById(id: string): Promise<{
    id: string;
    name: string;
    schedule: string;
    price: string;
    status: string;
    strength: string | null;
    categoryId: string | null;
  } | null> {
    // findFirst, not findUnique: the scoping extension adds `tenantId` to the
    // filter, and Prisma rejects a non-unique `where` on findUnique/update.
    const row = await this.prisma.product.findFirst({
      where: { id },
      select: {
        id: true,
        name: true,
        schedule: true,
        price: true,
        status: true,
        strength: true,
        categoryId: true,
      },
    });
    if (!row) return null;
    return {
      id: row.id,
      name: row.name,
      schedule: row.schedule,
      price: row.price.toString(),
      status: row.status,
      strength: row.strength,
      categoryId: row.categoryId,
    };
  }

  async update(tenantId: string, id: string, dto: UpdateProductDto, actorId: string): Promise<void> {
    await this.uow.transaction(async (tx) => {
      const existing = await this.uow.lockById<{ id: string; status: string }>(
        tx,
        'product',
        id,
        tenantId,
      );
      if (!existing) throw new NotFoundError('Product not found.');

      if (dto.categoryId !== undefined && dto.categoryId !== null) {
        const category = await tx.category.findFirst({
          where: { id: dto.categoryId, tenantId },
          select: { id: true },
        });
        if (category === null) throw new NotFoundError('Category not found.');
      }

      // updateMany for the same Prisma-unique-where reason; ownership is
      // proven by the row lock above.
      await tx.product.updateMany({
        where: { id },
        data: {
          ...(dto.categoryId !== undefined ? { categoryId: dto.categoryId } : {}),
          ...(dto.name !== undefined ? { name: dto.name } : {}),
          ...(dto.price !== undefined ? { price: new Prisma.Decimal(dto.price) } : {}),
          ...(dto.gstRate !== undefined ? { gstRate: new Prisma.Decimal(dto.gstRate) } : {}),
          ...(dto.status !== undefined
            ? { status: dto.status as 'ACTIVE' | 'INACTIVE' | 'ARCHIVED' }
            : {}),
        },
      });

      await this.audit.recordInTransaction(tx, {
        tenantId,
        action: 'catalog.product.updated',
        entity: 'Product',
        entityId: id,
        actorId,
        metadata: { ...(dto.name !== undefined ? { name: dto.name } : {}) },
      });
    });
  }
}
