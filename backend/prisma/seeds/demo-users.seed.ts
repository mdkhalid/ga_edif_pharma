import type { PrismaClient } from '@prisma/client';

import { SystemRole } from '@medichain/shared-types';

import { upsertDevUser } from './admin-user.seed';

/**
 * Demo accounts for every application, so each app can be walked through with a
 * user that has the right role rather than one that "can sign in and do
 * nothing".
 *
 * ## Which account belongs to which app
 *
 * - **Website** (buyer storefront): `buyer.admin@citycare.local` (BUYER_ADMIN)
 *   and `buyer@citycare.local` (BUYER_USER), both attached to the seeded
 *   "CityCare Pharmacy" demo organisation, so they see the demo catalogue,
 *   their own orders and their organisation's invoices.
 * - **Admin portal** (staff): the role-specific staff accounts below, each
 *   exercising a different capability bundle — catalogue, orders, finance,
 *   warehouse, support.
 * - **Mobile** (field sales): `sales@sunrisepharma.local` (SALES_REP), which can
 *   place orders on behalf of a customer but cannot approve them.
 *
 * ## Same rules as the admin-user seed
 *
 * Idempotent (upsert keyed on email), development-only (refuses in production),
 * and the password comes from `SEED_ADMIN_PASSWORD` when set — otherwise a
 * random one is printed once and can be regenerated with `--reset-password`.
 */
export async function seedDemoUsers(
  prisma: PrismaClient,
  tenantId: string,
  organisationId: string,
): Promise<void> {
  if (process.env['NODE_ENV'] === 'production') {
    console.log('  demo users    skipped — refusing to create sign-in accounts in production.');
    return;
  }

  const resetPassword = process.argv.includes('--reset-password');

  // ------------------------------------------------------------ staff (admin portal)
  const staff: readonly { email: string; fullName: string; roleCode: string; label: string }[] = [
    {
      email: 'catalog@sunrisepharma.local',
      fullName: 'Catalogue Manager',
      roleCode: SystemRole.CATALOG_MANAGER,
      label: 'catalogue manager',
    },
    {
      email: 'orders@sunrisepharma.local',
      fullName: 'Order Manager',
      roleCode: SystemRole.ORDER_MANAGER,
      label: 'order manager',
    },
    {
      email: 'finance@sunrisepharma.local',
      fullName: 'Finance Manager',
      roleCode: SystemRole.FINANCE,
      label: 'finance',
    },
    {
      email: 'warehouse@sunrisepharma.local',
      fullName: 'Warehouse Operator',
      roleCode: SystemRole.WAREHOUSE_OPERATOR,
      label: 'warehouse operator',
    },
    {
      email: 'support@sunrisepharma.local',
      fullName: 'Support Agent',
      roleCode: SystemRole.SUPPORT,
      label: 'support',
    },
    {
      email: 'sales@sunrisepharma.local',
      fullName: 'Field Sales Representative',
      roleCode: SystemRole.SALES_REP,
      label: 'sales rep (mobile)',
    },
  ];

  for (const user of staff) {
    await upsertDevUser(prisma, {
      email: user.email,
      fullName: user.fullName,
      tenantId,
      organisationId: null,
      roleCode: user.roleCode,
      resetPassword,
      label: user.label,
    });
  }

  // ------------------------------------------------------- buyers (website)
  // The organisation is the seeded demo pharmacy, so these accounts have a
  // credit account, orders and invoices to look at instead of an empty state.
  const buyers: readonly { email: string; fullName: string; roleCode: string; label: string }[] = [
    {
      email: 'buyer.admin@citycare.local',
      fullName: 'CityCare Buyer Administrator',
      roleCode: SystemRole.BUYER_ADMIN,
      label: 'buyer admin (website)',
    },
    {
      email: 'buyer@citycare.local',
      fullName: 'CityCare Buyer',
      roleCode: SystemRole.BUYER_USER,
      label: 'buyer (website)',
    },
  ];

  for (const user of buyers) {
    await upsertDevUser(prisma, {
      email: user.email,
      fullName: user.fullName,
      tenantId,
      organisationId,
      roleCode: user.roleCode,
      resetPassword,
      label: user.label,
    });
  }
}
