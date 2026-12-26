import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';

import { ListAuditLogQuery } from '../../src/modules/audit/api/dto/audit.dto';
import { ListProductsQuery } from '../../src/modules/catalog/api/dto/catalog.dto';
import { ListCategoriesQuery } from '../../src/modules/catalog/api/dto/category.dto';
import { ListCreditQuery } from '../../src/modules/credit/api/dto/credit.dto';
import { ListInvoicesQuery } from '../../src/modules/invoicing/api/dto/invoice.dto';
import { ListStockQuery } from '../../src/modules/inventory/api/dto/stock.dto';
import { ListRolesQuery, ListUsersQuery } from '../../src/modules/iam/api/dto/users-roles.dto';
import { ListJobsQuery } from '../../src/modules/jobs/api/dto/job.dto';
import { ListMyShipmentsQuery, ListShipmentsQuery } from '../../src/modules/logistics/api/dto/shipment.dto';
import { ListNotificationsQueryDto } from '../../src/modules/notifications/api/dto/notification.dto';
import { ListOrdersQuery } from '../../src/modules/orders/api/dto/order.dto';
import { ListPaymentsQuery } from '../../src/modules/payments/api/dto/payment.dto';
import { ListPrescriptionsQuery } from '../../src/modules/prescriptions/api/dto/prescription.dto';
import { ListPriceListsQuery } from '../../src/modules/pricing/api/dto/price-list.dto';
import { ListSchemesQueryDto } from '../../src/modules/pricing/api/dto/scheme.dto';
import { ListReturnsQuery } from '../../src/modules/returns/api/dto/return.dto';
import { SearchProductsQuery } from '../../src/modules/search/api/dto/search.dto';
import { ListSupportTicketsQuery } from '../../src/modules/support/api/dto/support-ticket.dto';
import { ListMySupportTicketsQuery } from '../../src/modules/support/api/dto/support-ticket-write.dto';

/**
 * Query params arrive as strings and the global ValidationPipe runs with
 * `transform: true` but `enableImplicitConversion: false`, so every numeric
 * field must coerce explicitly with `@Type(() => Number)`. A missing
 * decorator is a latent 400 that looks like a client bug —
 * `ListMySupportTicketsQuery` shipped that way and the buyer support screen
 * could never load tickets (fixed 2026-12-25).
 *
 * The other half of the same class is a *silent wrong result*:
 * `@Type(() => Boolean)` runs `Boolean(value)`, and `Boolean("false")` is
 * `true`, so `?unreadOnly=false` used to filter for unread rows only (fixed
 * 2026-12-26).
 *
 * This spec pins the whole class, not the two instances: every query DTO in
 * the codebase that declares `page`/`pageSize` must turn the query-string
 * `"2"` into the number `2`, and the one boolean query param must parse
 * `"false"` as false and reject anything it cannot parse.
 */

interface PagedQuery {
  page?: number;
  pageSize?: number;
}

type PagedQueryDto = new (...args: unknown[]) => PagedQuery;

/** Every `@Query()`-bound DTO that declares `page`/`pageSize`. */
const PAGED_QUERY_DTOS: ReadonlyArray<readonly [string, PagedQueryDto]> = [
  ['ListAuditLogQuery', ListAuditLogQuery],
  ['ListProductsQuery', ListProductsQuery],
  ['ListCategoriesQuery', ListCategoriesQuery],
  ['ListCreditQuery', ListCreditQuery],
  ['ListInvoicesQuery', ListInvoicesQuery],
  ['ListStockQuery', ListStockQuery],
  ['ListUsersQuery', ListUsersQuery],
  ['ListRolesQuery', ListRolesQuery],
  ['ListJobsQuery', ListJobsQuery],
  ['ListShipmentsQuery', ListShipmentsQuery],
  ['ListMyShipmentsQuery', ListMyShipmentsQuery],
  ['ListNotificationsQueryDto', ListNotificationsQueryDto],
  ['ListOrdersQuery', ListOrdersQuery],
  ['ListPaymentsQuery', ListPaymentsQuery],
  ['ListPrescriptionsQuery', ListPrescriptionsQuery],
  ['ListPriceListsQuery', ListPriceListsQuery],
  ['ListSchemesQueryDto', ListSchemesQueryDto],
  ['ListReturnsQuery', ListReturnsQuery],
  ['SearchProductsQuery', SearchProductsQuery],
  ['ListSupportTicketsQuery', ListSupportTicketsQuery],
  ['ListMySupportTicketsQuery', ListMySupportTicketsQuery],
];

describe('query DTO coercion (C2)', () => {
  for (const [name, dto] of PAGED_QUERY_DTOS) {
    it(`${name} coerces page and pageSize from the query string`, () => {
      const instance = plainToInstance(dto, { page: '2', pageSize: '25' });

      expect(instance.page).toBe(2);
      expect(instance.pageSize).toBe(25);
      expect(typeof instance.page).toBe('number');
      expect(typeof instance.pageSize).toBe('number');
    });
  }

  it('rejects a page that is not a number instead of paging with NaN', async () => {
    const instance = plainToInstance(ListOrdersQuery, { page: 'abc' });

    expect(instance.page).toBeNaN();

    const errors = await validate(instance);
    expect(errors.some((error) => error.property === 'page')).toBe(true);
  });

  describe('unreadOnly boolean (Boolean("false") is true)', () => {
    it('parses the query-string "false" as false', async () => {
      const instance = plainToInstance(ListNotificationsQueryDto, { unreadOnly: 'false' });

      expect(instance.unreadOnly).toBe(false);
      expect(await validate(instance)).toEqual([]);
    });

    it('parses the query-string "true" as true', async () => {
      const instance = plainToInstance(ListNotificationsQueryDto, { unreadOnly: 'true' });

      expect(instance.unreadOnly).toBe(true);
      expect(await validate(instance)).toEqual([]);
    });

    it('leaves an omitted flag omitted so the service applies no filter', async () => {
      const instance = plainToInstance(ListNotificationsQueryDto, {});

      expect(instance.unreadOnly).toBeUndefined();
      expect(await validate(instance)).toEqual([]);
    });

    it('rejects a value it cannot parse rather than guessing', async () => {
      const instance = plainToInstance(ListNotificationsQueryDto, { unreadOnly: 'yes' });

      expect(instance.unreadOnly).toBe('yes');

      const errors = await validate(instance);
      expect(errors.some((error) => error.property === 'unreadOnly')).toBe(true);
    });
  });
});
