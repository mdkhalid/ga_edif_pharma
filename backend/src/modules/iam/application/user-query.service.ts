import { Inject, Injectable } from '@nestjs/common';

import type { UserPage, UserStatus, UserSummary } from '@medichain/shared-types';

import { NotFoundError } from '../../../common/exceptions/domain.exception';
import { buildOffsetMeta, resolveOffset } from '../../../common/utils/pagination.util';
import { ExtendedPrismaClient, PRISMA_EXTENDED } from '../../../database/prisma.service';
import type { ListUsersQuery } from '../api/dto/users-roles.dto';

/**
 * The identity columns the reader may expose.
 *
 * Shared by the list and the post-write single read so the two can never drift:
 * a column added to one and not the other is how a secret would reach the wire
 * through the write path while the viewer stayed clean.
 */
const USER_SUMMARY_SELECT = {
  id: true,
  tenantId: true,
  email: true,
  phone: true,
  fullName: true,
  status: true,
  organisationId: true,
  mfaEnabled: true,
  lastLoginAt: true,
  createdAt: true,
  roles: { select: { role: { select: { code: true } } } },
} as const;

interface UserRow {
  readonly id: string;
  readonly tenantId: string | null;
  readonly email: string | null;
  readonly phone: string | null;
  readonly fullName: string;
  readonly status: UserStatus;
  readonly organisationId: string | null;
  readonly mfaEnabled: boolean;
  readonly lastLoginAt: Date | null;
  readonly createdAt: Date;
  readonly roles: readonly { readonly role: { readonly code: string } }[];
}

/**
 * Read-only user directory for the back office (B2).
 *
 * The tenant is filtered twice on purpose, as in the audit reader: the Prisma
 * scoping extension injects it from request context, and the explicit `tenantId`
 * here is a second check for a caller that briefly has no ambient context.
 *
 * Only identity and status columns are selected. Password hashes, TOTP secrets,
 * recovery-code digests and lockout counters are never read by this service, so
 * they cannot accidentally reach the wire even if the mapping below changes.
 * There is no write method: account creation and deactivation are a separate,
 * higher-risk slice.
 */
@Injectable()
export class UserQueryService {
  constructor(@Inject(PRISMA_EXTENDED) private readonly prisma: ExtendedPrismaClient) {}

  async list(tenantId: string, query: ListUsersQuery): Promise<UserPage> {
    const resolved = resolveOffset(query.page, query.pageSize);
    const search = query.search?.trim() ?? '';
    const role = query.role?.trim() ?? '';

    const where = {
      tenantId,
      ...(search !== ''
        ? {
            OR: [
              { fullName: { contains: search, mode: 'insensitive' as const } },
              { email: { contains: search, mode: 'insensitive' as const } },
              { phone: { contains: search, mode: 'insensitive' as const } },
            ],
          }
        : {}),
      ...(query.status !== undefined ? { status: query.status as never } : {}),
      ...(role !== '' ? { roles: { some: { role: { code: role } } } } : {}),
      ...(query.organisationId !== undefined ? { organisationId: query.organisationId } : {}),
    };

    const [rows, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        select: USER_SUMMARY_SELECT,
        // Stable tie-breaker: accounts created in the same transaction can share
        // a timestamp, and an unordered tie would repeat rows across pages.
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: resolved.skip,
        take: resolved.take,
      }),
      this.prisma.user.count({ where }),
    ]);

    return {
      data: (rows as unknown as readonly UserRow[]).map(toSummary),
      meta: buildOffsetMeta(total, resolved),
    };
  }

  /**
   * Reads one user after a write, using the same projection as the list.
   *
   * A missing row is a 404 rather than a null: a caller that just updated the
   * row and cannot read it back has a tenant mismatch or a concurrent delete,
   * and both deserve an explicit answer.
   */
  async getById(tenantId: string, id: string): Promise<UserSummary> {
    const row = await this.prisma.user.findFirst({
      where: { id, tenantId },
      select: USER_SUMMARY_SELECT,
    });

    if (row === null) throw new NotFoundError('User not found.');
    return toSummary(row as unknown as UserRow);
  }
}

function toSummary(row: UserRow): UserSummary {
  return {
    id: row.id,
    tenantId: row.tenantId,
    email: row.email,
    phone: row.phone,
    fullName: row.fullName,
    status: row.status,
    organisationId: row.organisationId,
    roles: row.roles.map((grant) => grant.role.code).sort(),
    mfaEnabled: row.mfaEnabled,
    lastLoginAt: row.lastLoginAt === null ? null : row.lastLoginAt.toISOString(),
    createdAt: row.createdAt.toISOString(),
  };
}
