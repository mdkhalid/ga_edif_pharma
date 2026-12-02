'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, createCatalogApi } from '@medichain/api-client';
import { Button, Card, CardDescription, CardHeader, CardTitle } from '@medichain/ui';
import type { CategorySummary } from '@medichain/shared-types';

import { callAuthed } from '@/features/auth/api';

/**
 * Category management.
 *
 * Deleting a category only clears it from its products; the backend uses
 * `ON DELETE SET NULL`, so a mis-click does not delete catalogued products.
 */
export function CatalogueCategoriesPanel() {
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);

  const categories = useQuery({
    queryKey: ['catalog', 'categories'],
    queryFn: () =>
      callAuthed((client) => createCatalogApi(client).listCategories({ pageSize: 100 })),
  });

  function refresh(): void {
    void queryClient.invalidateQueries({ queryKey: ['catalog', 'categories'] });
    void queryClient.invalidateQueries({ queryKey: ['catalog', 'browse'] });
  }

  const create = useMutation({
    mutationFn: (input: { name: string; description?: string }) =>
      callAuthed((client) => createCatalogApi(client).createCategory(input)),
    onMutate: () => setError(null),
    onSuccess: refresh,
    onError: (caught) =>
      setError(caught instanceof ApiError ? caught.message : 'Could not create the category.'),
  });

  const rename = useMutation({
    mutationFn: (input: { id: string; name: string }) =>
      callAuthed((client) => createCatalogApi(client).updateCategory(input.id, { name: input.name })),
    onMutate: () => setError(null),
    onSuccess: refresh,
    onError: (caught) =>
      setError(caught instanceof ApiError ? caught.message : 'Could not rename the category.'),
  });

  const remove = useMutation({
    mutationFn: (id: string) => callAuthed((client) => createCatalogApi(client).deleteCategory(id)),
    onMutate: () => setError(null),
    onSuccess: refresh,
    onError: (caught) =>
      setError(caught instanceof ApiError ? caught.message : 'Could not delete the category.'),
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>Categories</CardTitle>
        <CardDescription>
          Rename a category or delete one. Deleting clears it from its products; it does not delete
          them.
        </CardDescription>
      </CardHeader>

      <div className="space-y-3 px-6 pb-6">
        {error !== null ? <p className="text-sm text-red-600">{error}</p> : null}

        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            const name = String(form.get('name') ?? '').trim();
            if (name === '') return;
            const description = String(form.get('description') ?? '').trim();
            create.mutate({ name, ...(description === '' ? {} : { description }) });
            event.currentTarget.reset();
          }}
        >
          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-slate-700" htmlFor="category-name">
              Name
            </label>
            <input
              id="category-name"
              name="name"
              required
              maxLength={120}
              className="h-10 w-56 rounded-[var(--radius-control)] border border-slate-300 bg-white px-3 text-sm"
            />
          </div>
          <div className="space-y-1.5">
            <label
              className="block text-sm font-medium text-slate-700"
              htmlFor="category-description"
            >
              Description (optional)
            </label>
            <input
              id="category-description"
              name="description"
              maxLength={500}
              className="h-10 w-72 rounded-[var(--radius-control)] border border-slate-300 bg-white px-3 text-sm"
            />
          </div>
          <Button size="sm" type="submit" disabled={create.isPending}>
            Add category
          </Button>
        </form>

        {categories.isPending ? (
          <div className="h-16 animate-pulse rounded bg-slate-200" />
        ) : categories.isError || categories.data === undefined ? (
          <p className="text-sm text-slate-500">Could not load categories.</p>
        ) : categories.data.data.length === 0 ? (
          <p className="text-sm text-slate-500">No categories yet.</p>
        ) : (
          <ul className="divide-y divide-slate-200 rounded border border-slate-200">
            {categories.data.data.map((category) => (
              <CategoryRow
                key={category.id}
                category={category}
                busy={rename.isPending || remove.isPending}
                onRename={(name) => rename.mutate({ id: category.id, name })}
                onDelete={() => remove.mutate(category.id)}
              />
            ))}
          </ul>
        )}
      </div>
    </Card>
  );
}

function CategoryRow({
  category,
  busy,
  onRename,
  onDelete,
}: {
  category: CategorySummary;
  busy: boolean;
  onRename: (name: string) => void;
  onDelete: () => void;
}) {
  const [name, setName] = useState(category.name);

  return (
    <li className="flex flex-wrap items-center gap-3 p-3 text-sm">
      <input
        aria-label={`Name for ${category.name}`}
        value={name}
        onChange={(event) => setName(event.target.value)}
        maxLength={120}
        className="h-8 w-52 rounded-[var(--radius-control)] border border-slate-300 bg-white px-2 text-sm"
      />
      <span className="text-slate-500">{category.productCount} product(s)</span>
      {category.description !== null ? (
        <span className="text-slate-400">{category.description}</span>
      ) : null}
      <div className="ml-auto flex gap-2">
        <Button
          size="sm"
          variant="secondary"
          type="button"
          disabled={busy || name.trim() === '' || name.trim() === category.name}
          onClick={() => onRename(name.trim())}
        >
          Rename
        </Button>
        <Button size="sm" variant="secondary" type="button" disabled={busy} onClick={onDelete}>
          Delete
        </Button>
      </div>
    </li>
  );
}
