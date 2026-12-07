'use client';

import { Button, Input, Label } from '@medichain/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createCartApi } from '@medichain/api-client';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';

import { Notice } from '@/components/notice';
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
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Catalogue</h1>
        <p className="text-sm text-slate-500">
          Live prices and availability for your organisation.{' '}
          <Link href="/cart" className="text-brand-700 hover:underline">
            View cart
          </Link>
        </p>
      </div>

      {addToCart.isSuccess && (
        <div role="status" className="flex items-center justify-between p-3 bg-green-50 rounded text-green-800 text-sm">
          <span>Added to cart.</span>
          <Link href="/cart" className="font-medium text-brand-700 hover:underline">
            Go to cart →
          </Link>
        </div>
      )}

      {addToCart.isError && (
        <div role="alert" className="p-3 bg-red-100 rounded text-red-800 text-sm">
          Could not add that product to the cart. It may be out of stock — please try again.
        </div>
      )}

      <form onSubmit={handleSearch} className="flex items-end gap-3">
        <div className="flex-1 space-y-1">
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
        <Button type="submit">Search</Button>
      </form>

      {products.isError ? (
        <Notice
          title="We could not load the catalogue"
          description="Your session may have ended, or the API is unavailable. Reloading the page will try again."
        />
      ) : result === undefined ? (
        <ProductTableSkeleton />
      ) : result.data.length === 0 ? (
        <Notice
          title="No products found"
          description={
            search === ''
              ? 'The catalogue is empty. Products appear here once they have been created.'
              : `Nothing matches “${search}”. Try a shorter search term.`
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
