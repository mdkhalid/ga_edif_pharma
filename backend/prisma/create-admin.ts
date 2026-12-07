import { PrismaClient } from '@prisma/client';
import * as argon2 from 'argon2';
import { config as loadEnv } from 'dotenv';

import { SystemRole, UserStatus } from '@medichain/shared-types';

// `.env` is not present in the production image (configuration arrives as real
// container environment variables), so this is a no-op there. Locally it lets
// `npm run create:admin` work like the other `db:*` scripts, which get their
// environment from the Prisma CLI.
//
// `override` is on outside production on purpose: this repository has been
// bitten by a stale, process-level DATABASE_URL shadowing `backend/.env` and
// sending the client to the wrong port. A developer running the script means
// the file, not an inherited export.
loadEnv({
  path: ['.env.local', '.env'],
  override: process.env['NODE_ENV'] !== 'production',
});

/**
 * Creates (or updates) the first administrator in a deployed environment.
 *
 * The normal seed deliberately refuses to create sign-in accounts when
 * `NODE_ENV=production`, because a credential written into a seed file is a
 * back door. That leaves a fresh production database with roles but no way in.
 * This script is the deliberate act that fills the gap:
 *
 * ```bash
 * ADMIN_EMAIL=ops@example.com \
 * ADMIN_PASSWORD='a-long-random-password' \
 * ADMIN_NAME='Operations Lead' \
 * npm run create:admin
 * ```
 *
 * ## Super admin vs tenant admin
 *
 * Without `ADMIN_TENANT_CODE` the account is a **global** platform
 * administrator (`SUPER_ADMIN`, `tenant_id = NULL`): it can reach platform
 * routes and every tenant. With `ADMIN_TENANT_CODE=SUNRISE` it instead becomes a
 * `TENANT_ADMIN` inside that tenant — the account a real distributor's staff
 * uses day to day.
 *
 * ## Idempotent by email
 *
 * Re-running with the same email resets that account's password and makes sure
 * it holds the role. That is intentional: the safe recovery procedure for a
 * lost admin password is to run this again, not to edit the database by hand.
 */

const MIN_PASSWORD_LENGTH = 12;

function argument(name: string): string | undefined {
  const prefix = `--${name}=`;
  const match = process.argv.find((value) => value.startsWith(prefix));
  return match?.slice(prefix.length);
}

async function main(): Promise<void> {
  const email = (argument('email') ?? process.env['ADMIN_EMAIL'] ?? '').trim().toLowerCase();
  const password = argument('password') ?? process.env['ADMIN_PASSWORD'] ?? '';
  const fullName =
    argument('name') ?? process.env['ADMIN_NAME'] ?? 'Platform Administrator';
  const tenantCode = (argument('tenant') ?? process.env['ADMIN_TENANT_CODE'] ?? '')
    .trim()
    .toUpperCase();

  if (email === '') {
    throw new Error('ADMIN_EMAIL (or --email) is required.');
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    throw new Error(
      `ADMIN_PASSWORD (or --password) must be at least ${MIN_PASSWORD_LENGTH} characters.`,
    );
  }

  const prisma = new PrismaClient();

  try {
    // ------------------------------------------------ scope: platform or tenant
    let tenantId: string | null = null;
    let roleCode: string = SystemRole.SUPER_ADMIN;
    let scopeLabel = 'platform';

    if (tenantCode !== '') {
      const tenant = await prisma.tenant.findUnique({
        where: { code: tenantCode },
        select: { id: true, name: true },
      });
      if (tenant === null) {
        throw new Error(
          `Tenant "${tenantCode}" does not exist. Run \`npm run db:seed\` first, or omit ADMIN_TENANT_CODE for a platform admin.`,
        );
      }
      tenantId = tenant.id;
      roleCode = SystemRole.TENANT_ADMIN;
      scopeLabel = `tenant ${tenantCode} (${tenant.name})`;
    }

    const role = await prisma.role.findFirst({
      where: { code: roleCode, tenantId },
      select: { id: true },
    });
    if (role === null) {
      throw new Error(
        `Role ${roleCode} is not seeded for this scope. Run \`npm run db:seed\` first.`,
      );
    }

    const passwordHash = await argon2.hash(password, {
      type: argon2.argon2id,
      memoryCost: 19_456,
      timeCost: 2,
      parallelism: 1,
    });

    // ------------------------------------------------------ create or update
    const existing = await prisma.user.findFirst({
      where: { email, deletedAt: null },
      select: { id: true },
    });

    const userId =
      existing?.id ??
      (
        await prisma.user.create({
          data: {
            tenantId,
            email,
            fullName,
            passwordHash,
            status: UserStatus.ACTIVE,
            // No mailbox exists for the first admin yet; requiring verification
            // would lock the operator out of the deployment they just created.
            emailVerifiedAt: new Date(),
          },
          select: { id: true },
        })
      ).id;

    if (existing !== null) {
      await prisma.user.update({
        where: { id: userId },
        data: {
          tenantId,
          fullName,
          passwordHash,
          passwordChangedAt: new Date(),
          status: UserStatus.ACTIVE,
          // A password change must invalidate every existing session.
          sessions: {
            updateMany: {
              where: { revokedAt: null },
              data: { revokedAt: new Date(), revokedReason: 'PASSWORD_CHANGED' },
            },
          },
        },
      });
    }

    const hasRole = await prisma.userRole.findFirst({
      where: { userId, roleId: role.id },
      select: { id: true },
    });
    if (hasRole === null) {
      await prisma.userRole.create({ data: { userId, roleId: role.id } });
    }

    console.log(
      [
        '',
        existing === undefined ? '  admin created' : '  admin updated',
        `    email:    ${email}`,
        `    role:     ${roleCode}`,
        `    scope:    ${scopeLabel}`,
        '    password: the value you supplied (not echoed)',
        '    MFA:      enrolment is required at first sign-in.',
        '',
      ].join('\n'),
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
