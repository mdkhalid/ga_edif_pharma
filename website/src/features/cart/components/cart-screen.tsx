'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, createCartApi } from '@medichain/api-client';
import { Card, CardHeader, CardTitle, CardDescription } from '@medichain/ui';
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
      <div className="h-24 animate-pulse rounded-[var(--radius-card)] bg-slate-200" />
    );
  }

  if (cart.isError) {
    // A buyer who has never added anything has no ACTIVE cart, and the API
    // answers the lookup with `NOT_FOUND`. That is an empty cart, not a failure
    // — rendering the generic error card here would tell a first-time buyer to
    // "sign in again", which is both wrong and discouraging.
    const isNoCart = cart.error instanceof ApiError && cart.error.status === 404;
    if (isNoCart) {
      return (
        <div className="text-center py-12">
          <p className="text-slate-500">
            Your cart is empty.{' '}
            <Link href="/products" className="font-medium text-brand-700 hover:underline">
              Browse products
            </Link>
          </p>
        </div>
      );
    }
    return (
      <Card>
        <CardHeader>
          <CardTitle>Could not load cart</CardTitle>
          <CardDescription>Signing in again should fix it.</CardDescription>
        </CardHeader>
      </Card>
    );
  }
  if (cart.data === undefined) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Could not load cart</CardTitle>
          <CardDescription>Signing in again should fix it.</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const { items, total } = cart.data;

  if (items.length === 0) {
    return (
      <div className="text-center py-12">
        <p className="text-slate-500">
          Your cart is empty. <Link href="/products" className="font-medium text-brand-700 hover:underline">
            Browse products
          </Link>
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold text-slate-900">My Cart</h1>

      {(updateQuantity.isError || removeItem.isError) && (
        <div role="alert" className="p-3 bg-red-100 rounded text-red-800 text-sm">
          Could not update the cart. Please try again.
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full rounded border border-slate-200">
          <thead>
            <tr className="border-b border-slate-200">
              <th className="p-3 text-left text-sm font-medium text-slate-600">Product</th>
              <th className="p-3 text-left text-sm font-medium text-slate-600">Qty</th>
              <th className="p-3 text-left text-sm font-medium text-slate-600">Price</th>
              <th className="p-3 text-left text-sm font-medium text-slate-600">Total</th>
              <th className="p-3 text-left text-sm font-medium text-slate-600">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => {
              return (
                <tr key={item.productId} className="border-b border-slate-100">
                  <td className="p-3">
                    <div className="flex items-center gap-3">
                      <span className="font-medium text-slate-900">{item.productName}</span>
                    </div>
                  </td>
                  <td className="p-3">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        aria-label={`Decrease quantity of ${item.productName}`}
                        disabled={updateQuantity.isPending || removeItem.isPending}
                        onClick={() =>
                          Number(item.quantity) > 1
                            ? updateQuantity.mutate({
                                productId: item.productId,
                                quantity: Number(item.quantity) - 1,
                              })
                            : removeItem.mutate(item.productId)
                        }
                        className="h-7 w-7 rounded border border-slate-300 text-slate-600 hover:bg-slate-100 disabled:opacity-50"
                      >
                        −
                      </button>
                      <input
                        type="number"
                        min="1"
                        aria-label={`Quantity of ${item.productName}`}
                        value={editing?.productId === item.productId ? editing.value : Number(item.quantity)}
                        onChange={(event) =>
                          setEditing({ productId: item.productId, value: Number(event.target.value) })
                        }
                        onBlur={() => commitQuantity(item.productId, Number(item.quantity))}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter') {
                            event.currentTarget.blur();
                          }
                        }}
                        className="w-16 border rounded px-2 text-center"
                      />
                      <button
                        type="button"
                        aria-label={`Increase quantity of ${item.productName}`}
                        disabled={updateQuantity.isPending}
                        onClick={() =>
                          updateQuantity.mutate({
                            productId: item.productId,
                            quantity: Number(item.quantity) + 1,
                          })
                        }
                        className="h-7 w-7 rounded border border-slate-300 text-slate-600 hover:bg-slate-100 disabled:opacity-50"
                      >
                        +
                      </button>
                    </div>
                  </td>
                  <td className="p-3">
                    <span className="font-medium text-slate-900">₹{item.unitPrice.toString()}</span>
                  </td>
                  <td className="p-3">
                    <span className="font-medium text-slate-900">₹{item.lineTotal.toString()}</span>
                  </td>
                  <td className="p-3">
                    <button
                      type="button"
                      disabled={removeItem.isPending}
                      onClick={() => removeItem.mutate(item.productId)}
                      className="text-sm text-red-600 hover:underline disabled:opacity-50"
                    >
                      Remove
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <span className="text-sm text-slate-500">Subtotal</span>
          <span className="font-medium text-slate-900">₹{total.toString()}</span>
        </div>
        <Link
          href="/checkout"
          className="col-span-2 px-4 py-2 bg-brand-600 text-white rounded hover:bg-brand-700 text-center"
        >
          Checkout
        </Link>
      </div>
    </div>
  );
}
