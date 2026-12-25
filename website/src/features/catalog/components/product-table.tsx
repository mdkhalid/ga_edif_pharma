import type { ProductStatus, ScheduleClass } from '@medichain/shared-types';
import {
  Badge,
  Button,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeadCell,
  TableRow,
} from '@medichain/ui';

import { formatMoney } from '@/lib/format';

/**
 * A row of the shared product table.
 *
 * Deliberately narrower than the two response types that feed it:
 * `ProductSummary` carries a lifecycle status and `SaltSearchResult` carries an
 * `exact` flag, and each is shown only when present.
 */
export interface ProductTableRow {
  readonly id: string;
  readonly name: string;
  readonly schedule: ScheduleClass;
  readonly price: string;
  readonly status?: ProductStatus;
  readonly exact?: boolean;
}

/**
 * The product table, shared by catalogue browse and salt search.
 *
 * A table rather than a card grid: buyers compare prices and schedules down a
 * column, and tabular-nums keeps the decimal points aligned while they do.
 *
 * `onAddToCart` is optional: the catalogue passes it (the buyer's entry point
 * into ordering), and salt search omits it so the results table stays a pure
 * comparison view. When present an action column is rendered.
 */
export function ProductTable({
  rows,
  onAddToCart,
  pendingProductId,
}: {
  rows: readonly ProductTableRow[];
  onAddToCart?: (row: ProductTableRow) => void;
  pendingProductId?: string | null;
}) {
  return (
    <Table>
      <TableHead>
        <TableRow>
          <TableHeadCell>Product</TableHeadCell>
          <TableHeadCell>Schedule</TableHeadCell>
          <TableHeadCell className="text-right">Price</TableHeadCell>
          {onAddToCart === undefined ? null : (
            <TableHeadCell className="text-right">
              <span className="sr-only">Actions</span>
            </TableHeadCell>
          )}
        </TableRow>
      </TableHead>
      <TableBody>
        {rows.map((row) => {
          const isAdding = pendingProductId === row.id;

          return (
            <TableRow key={row.id}>
              <TableCell>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium text-slate-900">{row.name}</span>
                  {row.exact === true ? <Badge variant="success">Exact match</Badge> : null}
                  {row.status === undefined || row.status === 'ACTIVE' ? null : (
                    <Badge variant={row.status === 'ARCHIVED' ? 'neutral' : 'warning'}>
                      {row.status}
                    </Badge>
                  )}
                </div>
              </TableCell>
              <TableCell className="text-slate-600">{row.schedule}</TableCell>
              <TableCell className="text-right font-medium tabular-nums text-slate-900">
                {formatMoney(row.price)}
              </TableCell>
              {onAddToCart === undefined ? null : (
                <TableCell className="text-right">
                  <Button
                    size="sm"
                    loading={isAdding}
                    aria-label={isAdding ? `Adding ${row.name} to cart` : `Add ${row.name} to cart`}
                    leadingIcon={<PlusIcon />}
                    onClick={() => onAddToCart(row)}
                  >
                    {isAdding ? 'Adding…' : 'Add to cart'}
                  </Button>
                </TableCell>
              )}
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}

/**
 * The table's own loading state.
 *
 * A skeleton in the table's shape rather than a spinner, so the page does not jump
 * when the rows arrive: the header block and the rows mirror the real table, and
 * the action column is only drawn when the table has one.
 */
export function ProductTableSkeleton({
  rows = 5,
  withActions = false,
}: {
  rows?: number;
  withActions?: boolean;
}) {
  return (
    <div>
      <span className="sr-only" role="status">
        Loading products…
      </span>
      <div aria-hidden="true">
        <Table>
          <TableHead>
            <TableRow>
              <TableHeadCell>
                <Skeleton className="h-3 w-20" />
              </TableHeadCell>
              <TableHeadCell>
                <Skeleton className="h-3 w-16" />
              </TableHeadCell>
              <TableHeadCell className="text-right">
                <Skeleton className="h-3 w-12" />
              </TableHeadCell>
              {withActions ? (
                <TableHeadCell className="text-right">
                  <Skeleton className="h-3 w-20" />
                </TableHeadCell>
              ) : null}
            </TableRow>
          </TableHead>
          <TableBody>
            {Array.from({ length: rows }, (_unused, index) => (
              <TableRow key={index}>
                <TableCell>
                  <Skeleton className="h-4 w-2/3" />
                </TableCell>
                <TableCell>
                  <Skeleton className="h-4 w-12" />
                </TableCell>
                <TableCell className="text-right">
                  <Skeleton className="h-4 w-16" />
                </TableCell>
                {withActions ? (
                  <TableCell className="text-right">
                    <Skeleton className="h-8 w-24" />
                  </TableCell>
                ) : null}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

/** The glyph on the row action — a plus, for "add another one of this". */
function PlusIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-4 w-4"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
    </svg>
  );
}
