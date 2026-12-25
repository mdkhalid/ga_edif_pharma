'use client';

import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Label,
} from '@medichain/ui';
import { createCatalogApi } from '@medichain/api-client';
import {
  ProductStatus,
  type CategorySummary,
  type ProductSummary,
} from '@medichain/shared-types';

import { callAuthed } from '@/features/auth/api';

const STATUSES: readonly ProductStatus[] = [
  ProductStatus.ACTIVE,
  ProductStatus.INACTIVE,
  ProductStatus.ARCHIVED,
];

/** Selects have no shared primitive, so they borrow the Input ring and focus treatment. */
const SELECT_CLASS =
  'h-10 w-full rounded-[var(--radius-control)] bg-white px-3 text-sm text-slate-900 ring-1 ring-inset ring-slate-300 focus:outline focus:outline-2 focus:outline-offset-2 focus:outline-brand-700';

/**
 * Inline editor for a catalogue product.
 *
 * `UpdateProductDto` allows `name`, `price` and `status` to change
 * independently; this editor exposes the two an admin changes day to day — price
 * and lifecycle status. Name changes are rarer and intentionally left to a later
 * slice. Status is a real business control (archived withdraws a product without
 * deleting it, so old order lines still resolve).
 */
export function ProductEditDialog({
  product,
  categories,
  onClose,
}: {
  product: ProductSummary;
  categories: readonly CategorySummary[];
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [price, setPrice] = useState(product.price.toString());
  const [status, setStatus] = useState<ProductStatus>(product.status);
  const [categoryId, setCategoryId] = useState(product.categoryId ?? '');
  const [error, setError] = useState<string | null>(null);

  const update = useMutation({
    mutationFn: () =>
      callAuthed((client) =>
        createCatalogApi(client).update(product.id, {
          price: Number(price),
          status,
          categoryId: categoryId === '' ? null : categoryId,
        }),
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['catalog', 'browse'] });
      onClose();
    },
    onError: (err) => setError(err instanceof Error ? err.message : 'Could not update the product.'),
  });

  return (
    <Card variant="outlined">
      <CardHeader>
        <CardTitle>{product.name}</CardTitle>
        <CardDescription>Update the price, category and lifecycle status.</CardDescription>
      </CardHeader>

      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          setError(null);
          if (Number.isNaN(Number(price))) {
            setError('Price must be a number.');
            return;
          }
          update.mutate();
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="edit-price">Price (₹)</Label>
            <Input
              id="edit-price"
              inputMode="decimal"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="edit-category">Category</Label>
            <select
              id="edit-category"
              className={SELECT_CLASS}
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
            >
              <option value="">Uncategorised</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="edit-status">Status</Label>
            <select
              id="edit-status"
              className={SELECT_CLASS}
              value={status}
              onChange={(e) => setStatus(e.target.value as ProductStatus)}
            >
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
        </div>

        {error !== null && (
          <Alert variant="danger">
            <AlertTitle>Could not update the product</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        <div className="flex items-center gap-2">
          <Button type="submit" loading={update.isPending}>
            {update.isPending ? 'Saving…' : 'Save'}
          </Button>
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </form>
    </Card>
  );
}
