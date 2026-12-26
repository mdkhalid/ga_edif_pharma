'use client';

import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  Card,
  EmptyState,
  Input,
  Label,
  PageHeader,
} from '@medichain/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createCartApi } from '@medichain/api-client';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';

import { LinkButton } from '@/components/link-button';
import { Pagination } from '@/components/pagination';
import { CATALOGUE_PAGE_SIZE, listProducts } from '@/features/catalog/api';
import { callAuthed } from '@/features/auth/api';
import { ProductTable, ProductTableSkeleton } from '@/features/catalog/components/product-table';
import type { ProductTableRow } from '@/features/catalog/components/product-table';

/**
 * Catalogue browse.
 *
 * An authenticated screen rather than a crawlable page, and it has to be: the
 * endpoint requires `catalog:read`, prices are read per organisation and
 * availability is live stock. There is no anonymous catalogue to render — see the
 * note in the route's `page.tsx`.
 */
export function CatalogueScreen() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const queryClient = useQueryClient();

  const products = useQuery({
    queryKey: ['catalog', 'products', { page, search }],
    queryFn: () =>
      listProducts({
        page,
        pageSize: CATALOGUE_PAGE_SIZE,
        ...(search === '' ? {} : { search }),
      }),
  });

  function handleSearch(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    setSearch(String(new FormData(event.currentTarget).get('search') ?? '').trim());
    // A new filter is a new result set: holding page 7 of the previous one would
    // show an empty table that reads as "nothing matches".
    setPage(1);
  }

  const result = products.data;

  // One quantity per add — the buyer adjusts quantities in the cart, which keeps
  // the table row a single tap. The Idempotency-Key makes a double-tap safe.
  const addToCart = useMutation({
    mutationFn: (product: ProductTableRow) =>
      callAuthed((client) =>
        createCartApi(client).add({ productId: product.id, quantity: 1 }, crypto.randomUUID()),
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['cart', 'me'] }),
    onError: (err) => {
      console.error('Failed to add to cart:', err);
    },
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Catalogue"
        description="Live prices and availability for your organisation."
        actions={
          <LinkButton href="/cart" variant="secondary">
            <CartIcon />
            View cart
          </LinkButton>
        }
      />

      {addToCart.isSuccess && (
        <Alert variant="success" icon={<CheckCircleIcon />}>
          <AlertTitle>Added to cart.</AlertTitle>
          <AlertDescription>
            <Link
              href="/cart"
              className="font-medium text-brand-700 underline underline-offset-2 hover:text-brand-800"
            >
              Go to cart →
            </Link>
          </AlertDescription>
        </Alert>
      )}

      {addToCart.isError && (
        <Alert variant="danger" icon={<ExclamationCircleIcon />}>
          <AlertTitle>Could not add that product to the cart.</AlertTitle>
          <AlertDescription>It may be out of stock — please try again.</AlertDescription>
        </Alert>
      )}

      <Card variant="outlined" size="sm">
        <form onSubmit={handleSearch} className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1 space-y-1.5">
            <Label htmlFor="product-search">Search by brand name</Label>
            <Input
              id="product-search"
              name="search"
              type="search"
              defaultValue={search}
              maxLength={200}
              placeholder="Paracetamol"
            />
          </div>
          <Button type="submit" leadingIcon={<SearchIcon />}>
            Search
          </Button>
        </form>
      </Card>

      {products.isError ? (
        <Alert variant="danger" icon={<ExclamationCircleIcon />}>
          <AlertTitle>We could not load the catalogue</AlertTitle>
          <AlertDescription>
            Your session may have ended, or the API is unavailable. Reloading the page will try
            again.
          </AlertDescription>
        </Alert>
      ) : result === undefined ? (
        <ProductTableSkeleton withActions />
      ) : result.data.length === 0 ? (
        <EmptyState
          icon={<BoxIcon />}
          title="No products found"
          description={
            search === ''
              ? 'The catalogue is empty. Products appear here once they have been created.'
              : `Nothing matches “${search}”. Try a shorter search term.`
          }
          action={
            search === '' ? (
              <LinkButton href="/support">Contact support</LinkButton>
            ) : (
              <LinkButton href="/salt-search">Search by salt instead</LinkButton>
            )
          }
        />
      ) : (
        <div className="space-y-4">
          <ProductTable
            rows={result.data}
            onAddToCart={(row) => addToCart.mutate(row)}
            pendingProductId={addToCart.isPending ? addToCart.variables?.id : null}
          />
          <Pagination meta={result.meta} onPage={setPage} />
        </div>
      )}
    </div>
  );
}

/** The cart glyph, for the header action. */
function CartIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-5 w-5"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M2.25 3h1.386c.511 0 .955.343 1.087.835l.383 1.437M7.5 14.25a3 3 0 0 0-3 3h15.75m-12.75-3h11.218c1.121-2.3 2.1-4.684 2.924-7.138a60.114 60.114 0 0 0-16.536-1.84M7.5 14.25 5.106 5.272M6 20.25a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0Zm12.75 0a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0Z"
      />
    </svg>
  );
}

/** The magnifier, for the search button. */
function SearchIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-4 w-4"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <path strokeLinecap="round" strokeLinejoin="round" d="m21 21-4.35-4.35M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z" />
    </svg>
  );
}

/** The tick, for the "added to cart" confirmation. */
function CheckCircleIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-5 w-5"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75 11.25 15 15 9.75M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />
    </svg>
  );
}

/** The exclamation, for the failure messages. */
function ExclamationCircleIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-5 w-5"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M12 9v3.75m9-.75a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9 3.75h.008v.008H12v-.008Z"
      />
    </svg>
  );
}

/** The carton, for the empty catalogue. */
function BoxIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-5 w-5"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M20.25 7.5 12 3 3.75 7.5M20.25 7.5v9L12 20.5m-8.25-4.5v-9M12 12l8.25-4.5M12 12v8.5M12 12 3.75 7.5"
      />
    </svg>
  );
}
