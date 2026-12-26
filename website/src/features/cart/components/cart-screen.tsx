'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, createCartApi } from '@medichain/api-client';
import {
  Alert,
  AlertDescription,
  Button,
  Card,
  EmptyState,
  Input,
  PageHeader,
  Skeleton,
  StatTile,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeadCell,
  TableRow,
  linkButtonClasses,
} from '@medichain/ui';
import Link from 'next/link';
import { useState } from 'react';

import { callAuthed } from '@/features/auth/api';

/**
 * The cart.
 *
 * Split out of `app/(app)/cart/page.tsx` so that file can stay a server
 * component and keep its `metadata`: a `'use client'` page cannot export it.
 *
 * `callAuthed` takes a callback and hands it a client. That is what lets it
 * refresh once and retry on a 401, with the single-flight guard around the
 * refresh that makes concurrent 401s safe — so the call is passed as a closure
 * rather than the client being obtained first and used separately.
 */
export function CartScreen() {
  const queryClient = useQueryClient();
  const cart = useQuery({
    queryKey: ['cart', 'me'],
    queryFn: () => callAuthed((client) => createCartApi(client).get()),
  });

  // Every cart mutation invalidates the cart query, so the totals refetch from
  // the server rather than being recomputed client-side — the server's pricing
  // is the number the order will actually use.
  const refreshCart = (): Promise<unknown> =>
    queryClient.invalidateQueries({ queryKey: ['cart', 'me'] });

  const updateQuantity = useMutation({
    mutationFn: (input: { productId: string; quantity: number }) =>
      callAuthed((client) =>
        createCartApi(client).updateQuantity(input.productId, input.quantity),
      ),
    onSuccess: () => refreshCart(),
  });

  const removeItem = useMutation({
    mutationFn: (productId: string) =>
      callAuthed((client) => createCartApi(client).remove(productId)),
    onSuccess: () => refreshCart(),
  });

  /** The quantity the row had when the user started editing; committing on blur. */
  const [editing, setEditing] = useState<{ productId: string; value: number } | null>(
    null,
  );

  function commitQuantity(productId: string, currentQuantity: number): void {
    const value = editing?.productId === productId ? editing.value : currentQuantity;
    setEditing(null);
    if (!Number.isInteger(value) || value === currentQuantity) return;
    if (value <= 0) {
      removeItem.mutate(productId);
    } else {
      updateQuantity.mutate({ productId, quantity: value });
    }
  }

  if (cart.isPending) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-48" />
        <Skeleton className="h-64 w-full rounded-[var(--radius-card)]" />
        <Skeleton className="h-28 w-full rounded-[var(--radius-card)]" />
      </div>
    );
  }

  if (cart.isError) {
    // A buyer who has never added anything has no ACTIVE cart, and the API
    // answers the lookup with `NOT_FOUND`. That is an empty cart, not a failure
    // — rendering the generic error card here would tell a first-time buyer to
    // "sign in again", which is both wrong and discouraging.
    const isNoCart = cart.error instanceof ApiError && cart.error.status === 404;
    if (isNoCart) {
      return <EmptyCart />;
    }
    return (
      <Card variant="elevated">
        <p className="text-lg font-semibold text-slate-900">Could not load cart</p>
        <p className="mt-1 text-sm text-slate-500">Signing in again should fix it.</p>
      </Card>
    );
  }

  if (cart.data === undefined) {
    return (
      <Card variant="elevated">
        <p className="text-lg font-semibold text-slate-900">Could not load cart</p>
        <p className="mt-1 text-sm text-slate-500">Signing in again should fix it.</p>
      </Card>
    );
  }

  const { items, total } = cart.data || {};
  const safeTotal = total || '0';

  if (items.length === 0) {
    return <EmptyCart />;
  }

  const busy = updateQuantity.isPending || removeItem.isPending;

  return (
    <div className="space-y-6">
      <PageHeader
        title="My cart"
        description="Quantities and prices come from the server, so this is what the order will use."
        actions={
          <Link href="/products" className={linkButtonClasses({ variant: 'secondary' })}>
            Browse products
          </Link>
        }
      />

      {(updateQuantity.isError || removeItem.isError) && (
        <Alert variant="danger">
          <AlertDescription>Could not update the cart. Please try again.</AlertDescription>
        </Alert>
      )}

      <Table>
        <TableHead>
          <TableRow>
            <TableHeadCell>Product</TableHeadCell>
            <TableHeadCell>Quantity</TableHeadCell>
            <TableHeadCell className="text-right">Unit price</TableHeadCell>
            <TableHeadCell className="text-right">Line total</TableHeadCell>
            <TableHeadCell>
              <span className="sr-only">Actions</span>
            </TableHeadCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {items.map((item) => (
            <TableRow key={item.productId}>
              <TableCell>
                <span className="font-medium text-slate-900">{item.productName}</span>
              </TableCell>
              <TableCell>
                <div className="flex items-center gap-1.5">
                  <Button
                    size="sm"
                    variant="secondary"
                    aria-label={`Decrease quantity of ${item.productName}`}
                    disabled={busy}
                    onClick={() =>
                      Number(item.quantity) > 1
                        ? updateQuantity.mutate({
                            productId: item.productId,
                            quantity: Number(item.quantity) - 1,
                          })
                        : removeItem.mutate(item.productId)
                    }
                  >
                    −
                  </Button>
                  <Input
                    type="number"
                    min="1"
                    aria-label={`Quantity of ${item.productName}`}
                    value={
                      editing?.productId === item.productId
                        ? editing.value
                        : Number(item.quantity)
                    }
                    onChange={(event) =>
                      setEditing({ productId: item.productId, value: Number(event.target.value) })
                    }
                    onBlur={() => commitQuantity(item.productId, Number(item.quantity))}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') {
                        event.currentTarget.blur();
                      }
                    }}
                    className="h-8 w-20 text-center"
                  />
                  <Button
                    size="sm"
                    variant="secondary"
                    aria-label={`Increase quantity of ${item.productName}`}
                    disabled={busy}
                    onClick={() =>
                      updateQuantity.mutate({
                        productId: item.productId,
                        quantity: Number(item.quantity) + 1,
                      })
                    }
                  >
                    +
                  </Button>
                </div>
              </TableCell>
              <TableCell className="text-right tabular-nums">
                ₹{item.unitPrice.toString()}
              </TableCell>
              <TableCell className="text-right font-medium tabular-nums text-slate-900">
                ₹{item.lineTotal.toString()}
              </TableCell>
              <TableCell className="text-right">
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={busy}
                  onClick={() => removeItem.mutate(item.productId)}
                  className="text-danger-500 hover:bg-red-50"
                >
                  Remove
                </Button>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      <Card variant="elevated" className="flex flex-wrap items-center justify-between gap-6">
        <div className="grid flex-1 grid-cols-2 gap-3 sm:max-w-md">
          <StatTile label="Items" value={items.length} />
          <StatTile label="Subtotal" value={items.length > 0 ? `₹${safeTotal}` : '₹0'} />
          <StatTile label="Tax" value={items.length > 0 ? `₹${(cart.data as any)?.tax || 0}` : `₹0`} />
          <StatTile label="Shipping" value={items.length > 0 ? `₹${(cart.data as any)?.shipping || 0}` : `₹0`} />
          <StatTile label="Grand Total" value={items.length > 0 ? `₹${(cart.data as any)?.grandTotal || (total || '0')}` : `₹${safeTotal}`} />
        </div>
        <Link href="/checkout" className={linkButtonClasses({ size: 'lg' })}>
          Proceed to checkout
        </Link>
      </Card>
    </div>
  );
}

function EmptyCart() {
  return (
    <div className="space-y-6">
      <PageHeader title="My cart" description="Nothing here yet." />
      <EmptyState
        title="Your cart is empty"
        description="Add products from the catalogue, or find them by salt composition when you are not sure of the brand."
        icon={
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M6 6h15l-1.5 9h-12L6 6Zm0 0-.7-3H3m6 18a1 1 0 1 0 0-2 1 1 0 0 0 0 2Zm10 0a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z"
            />
          </svg>
        }
        action={
          <Link href="/products" className={linkButtonClasses()}>
            Browse products
          </Link>
        }
      />
    </div>
  );
}
