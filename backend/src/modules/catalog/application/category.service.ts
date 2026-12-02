import { Inject, Injectable } from '@nestjs/common';

import type { CategoryPage, CategorySummary } from '@medichain/shared-types';

import { NotFoundError } from '../../../common/exceptions/domain.exception';
import { buildOffsetMeta, resolveOffset } from '../../../common/utils/pagination.util';
import { ExtendedPrismaClient, PRISMA_EXTENDED } from '../../../database/prisma.service';
import { UnitOfWork } from '../../../database/unit-of-work';
import { AuditService } from '../../audit';
import type {
  CreateCategoryDto,
  ListCategoriesQuery,
  UpdateCategoryDto,
} from '../api/dto/category.dto';

interface CategoryRow {
  readonly id: string;
  readonly tenantId: string;
  readonly name: string;
  readonly description: string | null;
  readonly createdAt: Date;
  readonly _count: { readonly products: number };
}

/**
 * Catalogue categories.
 *
 * A category is a tenant-owned label, not a tree. Renaming is a write and is
 * audited; deleting one clears `product.category_id` via `ON DELETE SET NULL`,
 * so a mistake removes the grouping rather than the products.
 *
 * The tenant filter is explicit as well as injected, matching the other readers
 * and writers — the extension already scopes it, and the explicit `tenantId` is
 * the second check.
 */
@Injectable()
export class CategoryService {
  constructor(
    @Inject(PRISMA_EXTENDED) private readonly prisma: ExtendedPrismaClient,
    private readonly uow: UnitOfWork,
    private readonly audit: AuditService,
  ) {}

  async list(tenantId: string, query: ListCategoriesQuery): Promise<CategoryPage> {
    const resolved = resolveOffset(query.page, query.pageSize);
    const search = query.search?.trim() ?? '';

    const where = {
      tenantId,
      ...(search === ''
        ? {}
        : { name: { contains: search, mode: 'insensitive' as const } }),
    };

    const [rows, total] = await Promise.all([
      this.prisma.category.findMany({
        where,
        select: {
          id: true,
          tenantId: true,
          name: true,
          description: true,
          createdAt: true,
          _count: { select: { products: true } },
        },
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
        skip: resolved.skip,
        take: resolved.take,
      }),
      this.prisma.category.count({ where }),
    ]);

    return {
      data: (rows as unknown as readonly CategoryRow[]).map(toSummary),
      meta: buildOffsetMeta(total, resolved),
    };
  }

  async create(tenantId: string, dto: CreateCategoryDto, actorId: string): Promise<CategorySummary> {
    const id = await this.uow.transaction(async (tx) => {
      const created = await tx.category.create({
        data: {
          tenantId,
          name: dto.name.trim(),
          description: dto.description?.trim() || null,
        },
        select: { id: true },
      });

      await this.audit.recordInTransaction(tx, {
        tenantId,
        action: 'catalog.category.created',
        entity: 'Category',
        entityId: created.id,
        actorId,
        metadata: { name: dto.name.trim() },
      });

      return created.id;
    });

    return this.getById(tenantId, id);
  }

  async update(
    tenantId: string,
    id: string,
    dto: UpdateCategoryDto,
    actorId: string,
  ): Promise<CategorySummary> {
    await this.uow.transaction(async (tx) => {
      const existing = await tx.category.findFirst({
        where: { id, tenantId },
        select: { id: true, name: true },
      });
      if (existing === null) throw new NotFoundError('Category not found.');

      await tx.category.updateMany({
        where: { id },
        data: {
          ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
          ...(dto.description !== undefined
            ? { description: dto.description.trim() || null }
            : {}),
        },
      });

      await this.audit.recordInTransaction(tx, {
        tenantId,
        action: 'catalog.category.updated',
        entity: 'Category',
        entityId: id,
        actorId,
        metadata: {
          ...(dto.name !== undefined ? { from: existing.name, to: dto.name.trim() } : {}),
        },
      });
    });

    return this.getById(tenantId, id);
  }

  async remove(tenantId: string, id: string, actorId: string): Promise<void> {
    await this.uow.transaction(async (tx) => {
      const deleted = await tx.category.deleteMany({ where: { id, tenantId } });
      if (deleted.count === 0) throw new NotFoundError('Category not found.');

      await this.audit.recordInTransaction(tx, {
        tenantId,
        action: 'catalog.category.deleted',
        entity: 'Category',
        entityId: id,
        actorId,
      });
    });
  }

  private async getById(tenantId: string, id: string): Promise<CategorySummary> {
    const row = await this.prisma.category.findFirst({
      where: { id, tenantId },
      select: {
        id: true,
        tenantId: true,
        name: true,
        description: true,
        createdAt: true,
        _count: { select: { products: true } },
      },
    });

    if (row === null) throw new NotFoundError('Category not found.');
    return toSummary(row as unknown as CategoryRow);
  }
}

function toSummary(row: CategoryRow): CategorySummary {
  return {
    id: row.id,
    tenantId: row.tenantId,
    name: row.name,
    description: row.description,
    productCount: row._count.products,
    createdAt: row.createdAt.toISOString(),
  };
}
