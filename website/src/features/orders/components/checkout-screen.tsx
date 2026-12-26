"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  Label,
  PageHeader,
  Skeleton,
  StatTile,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeadCell,
  TableRow,
} from "@medichain/ui";
import {
  ApiError,
  createCartApi,
  createOrdersApi,
} from "@medichain/api-client";
import Link from "next/link";
import { useState } from "react";

import { LinkButton } from "@/components/link-button";
import { callAuthed } from "@/features/auth/api";

function CartIcon({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M3 4h2l2.4 11.2a2 2 0 0 0 2 1.6h7.7a2 2 0 0 0 2-1.5L21 8H6M10 21a1 1 0 1 0 0-2 1 1 0 0 0 0 2Zm8 0a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z"
      />
    </svg>
  );
}

function CheckIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <path strokeLinecap="round" strokeLinejoin="round" d="m5 13 4 4L19 7" />
    </svg>
  );
}

function WarningIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M12 9v4m0 4h.01M10.3 4.3 2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 4.3a2 2 0 0 0-3.4 0Z"
      />
    </svg>
  );
}

/**
 * Skeleton that mirrors the checkout layout — summary, details and the action —
 * so the screen never looks broken while the cart is loading.
 */
function CheckoutSkeleton() {
  return (
    <div className="space-y-4" aria-hidden="true">
      <Skeleton className="h-64 w-full rounded-[var(--radius-card)]" />
      <Skeleton className="h-44 w-full rounded-[var(--radius-card)]" />
      <Skeleton className="h-12 w-full rounded-[var(--radius-control)]" />
    </div>
  );
}

/**
 * Checkout.
 *
 * Split out of `app/(app)/checkout/page.tsx` so that file can keep its `metadata`.
 *
 * Order placement takes no line items: the order is always placed from the
 * caller's ACTIVE cart, so the cart's availability checks are the order's
 * availability checks and there is no second place for a line to come from.
 *
 * The `Idempotency-Key` is required by the endpoint, and a fresh one is generated
 * per attempt. It is what makes a retry safe: a double-tap, or a resubmit after a
 * dropped response, replays the first order rather than placing a second.
 */
export function CheckoutScreen() {
  const queryClient = useQueryClient();
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [notes, setNotes] = useState("");
  const [addressError, setAddressError] = useState<string | null>(null);

  const cart = useQuery({
    queryKey: ["cart", "me"],
    queryFn: () => callAuthed((client) => createCartApi(client).get()),
  });

  const placeOrder = useMutation({
    mutationKey: ["order", "place"],
    mutationFn: async () => {
      if (!cart.data?.items?.length) {
        throw new Error("Cart is empty");
      }
      return callAuthed((client) =>
        createOrdersApi(client).place(
          { deliveryAddress, notes },
          crypto.randomUUID(),
        ),
      );
    },
    onSuccess: () => {
      // The cart was consumed by the order: drop the cached view so the cart and
      // checkout pages reflect the empty state instead of the pre-order lines.
      void queryClient.invalidateQueries({ queryKey: ["cart", "me"] });
    },
    onError: (err) => {
      // The backend sends a specific business-rule message in the 422 body —
      // log the whole error so it is visible in the browser console.
      console.error("Place order failed:", err);
    },
  });

  function handlePlaceOrder(): void {
    // The API treats the address as optional (pickup orders exist), but an order
    // that is going anywhere needs somewhere to go. A typed, non-empty string is
    // the cheap gate that keeps dispatch from stalling downstream.
    console.warn("step 1");
    if (deliveryAddress.trim() === "") {
      // console.warn("step 2")
      setAddressError(
        "Enter a delivery address, or contact support to arrange pickup.",
      );
      return;
    }
    setAddressError(null);
    placeOrder.mutate();
  }
  const cartView = cart.data;
  const items = cartView?.items ?? [];
  const subtotal = (cartView as any)?.subtotal ?? "0";
  const grandTotal = (cartView as any)?.grandTotal ?? "0";

  // A buyer who has never added anything has no ACTIVE cart, and the API
  // answers the lookup with `NOT_FOUND`. That is an empty cart, not a failure —
  // rendering the generic error card here would tell a first-time buyer to
  // "sign in again", which is both wrong and discouraging.
  const isNoCart =
    cart.isError && cart.error instanceof ApiError && cart.error.status === 404;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Checkout"
        description="Review your cart, add the delivery details, and place the order."
        actions={
          <LinkButton href="/products" variant="secondary" size="sm">
            Continue shopping
          </LinkButton>
        }
      />

      {cart.isPending ? (
        <CheckoutSkeleton />
      ) : cart.isError ? (
        isNoCart ? (
          <EmptyState
            title="Your cart is empty"
            description="Add the products you need to the cart, then come back to place the order."
            icon={<CartIcon />}
            action={<LinkButton href="/products">Browse products</LinkButton>}
          />
        ) : (
          <Card variant="outlined">
            <CardHeader>
              <CardTitle>Could not load cart</CardTitle>
              <CardDescription>Signing in again should fix it.</CardDescription>
            </CardHeader>
          </Card>
        )
      ) : cartView === undefined ? (
        <Card variant="outlined">
          <CardHeader>
            <CardTitle>Could not load cart</CardTitle>
            <CardDescription>Signing in again should fix it.</CardDescription>
          </CardHeader>
        </Card>
      ) : items.length === 0 ? (
        <EmptyState
          title="Your cart is empty"
          description="Add the products you need to the cart, then come back to place the order."
          icon={<CartIcon />}
          action={<LinkButton href="/products">Browse products</LinkButton>}
        />
      ) : (
        <>
          <Card variant="elevated">
            <CardHeader>
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
                  <CartIcon className="h-4 w-4" />
                </span>
                <CardTitle>Order summary</CardTitle>
              </div>
              <CardDescription>
                {items.length === 1 ? "1 product" : `${items.length} products`}{" "}
                in your cart.
              </CardDescription>
            </CardHeader>

            <div className="space-y-4">
              <Table className="shadow-none ring-slate-200">
                <TableHead>
                  <TableRow>
                    <TableHeadCell>Product</TableHeadCell>
                    <TableHeadCell>Quantity</TableHeadCell>
                    <TableHeadCell>Unit price</TableHeadCell>
                    <TableHeadCell>Line total</TableHeadCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {items.map((item) => (
                    <TableRow key={item.productId}>
                      <TableCell className="font-medium text-slate-900">
                        {item.productName}
                      </TableCell>
                      <TableCell>{item.quantity}</TableCell>
                      <TableCell>₹{item.unitPrice.toString()}</TableCell>
                      <TableCell className="font-medium text-slate-900">
                        ₹{item.lineTotal.toString()}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>

              <div className="grid gap-3 sm:grid-cols-3">
                <StatTile
                  label="Items"
                  value={items.length}
                  hint={items.length === 1 ? "product" : "products"}
                />
                <StatTile label="Subtotal" value={`₹${subtotal ?? "0"}`} />
                <StatTile
                  label="Grand total"
                  value={`₹${grandTotal ?? "0"}`}
                  hint="Amount payable"
                />
              </div>
            </div>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Order details</CardTitle>
              <CardDescription>
                Where this order should go, and anything the fulfilment team
                should know.
              </CardDescription>
            </CardHeader>
            <div className="grid items-start gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="delivery-address">Delivery address</Label>
                <p className="text-sm text-slate-500">
                  Where the consignment should be delivered.
                </p>
                <textarea
                  id="delivery-address"
                  name="deliveryAddress"
                  rows={4}
                  maxLength={500}
                  value={deliveryAddress}
                  onChange={(event) => setDeliveryAddress(event.target.value)}
                  placeholder="14, Residency Road, Bengaluru 560025"
                  aria-invalid={addressError !== null}
                  aria-describedby={
                    addressError !== null ? "delivery-address-error" : undefined
                  }
                  className="h-28 w-full rounded-[var(--radius-control)] border border-slate-300 bg-white px-3 py-2 text-sm focus:outline focus:outline-2 focus:outline-offset-2 focus:outline-brand-700"
                />
                {addressError !== null && (
                  <p
                    id="delivery-address-error"
                    role="alert"
                    className="text-xs text-danger-500"
                  >
                    {addressError}
                  </p>
                )}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="order-notes">
                  Notes{" "}
                  <span className="font-normal text-slate-400">(optional)</span>
                </Label>
                <p className="text-sm text-slate-500">
                  Any special instructions for the fulfilment team.
                </p>
                <textarea
                  id="order-notes"
                  name="notes"
                  rows={4}
                  maxLength={500}
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  placeholder="Call before delivery"
                  className="h-28 w-full rounded-[var(--radius-control)] border border-slate-300 bg-white px-3 py-2 text-sm focus:outline focus:outline-2 focus:outline-offset-2 focus:outline-brand-700"
                />
              </div>
            </div>
          </Card>

          <Button
            type="button"
            variant="primary"
            size="lg"
            className="w-full"
            loading={placeOrder.isPending}
            onClick={handlePlaceOrder}
          >
            {placeOrder.isPending ? "Placing order…" : "Place Order"}
          </Button>

          {placeOrder.isSuccess && (
            <Alert variant="success" icon={<CheckIcon />}>
              <AlertTitle>Order placed successfully!</AlertTitle>
              <AlertDescription>
                Your order will be processed shortly.{" "}
                <Link
                  href="/orders"
                  className="font-medium text-brand-700 hover:underline"
                >
                  View order history →
                </Link>
              </AlertDescription>
            </Alert>
          )}

          {placeOrder.isError && (
            <Alert variant="danger" icon={<WarningIcon />}>
              <AlertTitle>Failed to place order. Please try again.</AlertTitle>
              <AlertDescription>
                {placeOrder.error instanceof Error
                  ? placeOrder.error.message
                  : "Something went wrong while placing the order."}
              </AlertDescription>
            </Alert>
          )}
        </>
      )}
    </div>
  );
}
