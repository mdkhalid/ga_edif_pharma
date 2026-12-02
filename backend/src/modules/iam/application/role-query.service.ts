import { Inject, Injectable } from '@nestjs/common';

import type { RolePage, RoleSummary } from '@medichain/shared-types';

import { NotFoundError } from '../../../common/exceptions/domain.exception';
import { buildOffsetMeta, resolveOffset } from '../../../common/utils/pagination.util';
import { ExtendedPrismaClient, PRISMA_EXTENDED } from '../../../database/prisma.service';
import type { ListRolesQuery } from '../api/dto/users-roles.dto';

/**
 * The role projection the reader may expose, shared by list and post-write read
 * so the two cannot drift apart.
 */
const ROLE_SUMMARY_SELECT = {
  id: true,
  tenantId: true,
  code: true,
  name: true,
  description: true,
  isSystem: true,
  createdAt: true,
  capabilities: { select: { capability: true } },
  _count: { select: { users: true } },
} as const;

interface RoleRow {
  readonly id: string;
  readonly tenantId: string | null;
  readonly code: string;
  readonly name: string;
  readonly description: string | null;
  readonly isSystem: boolean;
  readonly createdAt: Date;
  readonly capabilities: readonly { readonly capability: string }[];
  readonly _count: { readonly users: number };
}

/**
 * Read-only role directory for the back office (B2).
 *
 * Roles are tenant-scoped rows, so the extension injects the tenant filter; the
 * explicit `tenantId` here is defence in depth, matching the user and audit
 * readers. Capabilities and grant counts are read through the join tables with
 * a narrowed `select`, so no grant from another role or tenant is exposed.
 * Like the user reader, this service has no write method.
 */
@Injectable()
export class RoleQueryService {
  constructor(@Inject(PRISMA_EXTENDED) private readonly prisma: ExtendedPrismaClient) {}

  async list(tenantId: string, query: ListRolesQuery): Promise<RolePage> {
    const resolved = resolveOffset(query.page, query.pageSize);
    const search = query.search?.trim() ?? '';

    const where = {
      tenantId,
      ...(search !== ''
        ? {
            OR: [
              { code: { contains: search, mode: 'insensitive' as const } },
              { name: { contains: search, mode: 'insensitive' as const } },
            ],
          }
        : {}),
    };

    const [rows, total] = await Promise.all([
      this.prisma.role.findMany({
        where,
        select: ROLE_SUMMARY_SELECT,
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
        skip: resolved.skip,
        take: resolved.take,
      }),
      this.prisma.role.count({ where }),
    ]);

    return {
      data: (rows as unknown as readonly RoleRow[]).map(toSummary),
      meta: buildOffsetMeta(total, resolved),
    };
  }

  /** Reads one role after a write, using the same projection as the list. */
  async getById(tenantId: string, id: string): Promise<RoleSummary> {
    const row = await this.prisma.role.findFirst({
      where: { id, tenantId },
      select: ROLE_SUMMARY_SELECT,
    });

    if (row === null) throw new NotFoundError('Role not found.');
    return toSummary(row as unknown as RoleRow);
  }
}

function toSummary(row: RoleRow): RoleSummary {
  return {
    id: row.id,
    tenantId: row.tenantId,
    code: row.code,
    name: row.name,
    description: row.description,
    isSystem: row.isSystem,
    capabilities: row.capabilities.map((grant) => grant.capability).sort(),
    userCount: row._count.users,
    createdAt: row.createdAt.toISOString(),
  };
}
