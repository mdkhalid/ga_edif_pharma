'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, createCatalogApi } from '@medichain/api-client';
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
  Input,
  Label,
  Skeleton,
} from '@medichain/ui';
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

  const categoriesForbidden =
    categories.error instanceof ApiError && categories.error.isForbidden;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Categories</CardTitle>
        <CardDescription>
          Rename a category or delete one. Deleting clears it from its products; it does not delete
          them.
        </CardDescription>
      </CardHeader>

      <div className="space-y-4">
        {error !== null ? (
          <Alert variant="danger">
            <AlertTitle>That category change did not go through</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}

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
            <Label htmlFor="category-name">Name</Label>
            <Input id="category-name" name="name" required maxLength={120} className="sm:w-56" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="category-description">Description (optional)</Label>
            <Input
              id="category-description"
              name="description"
              maxLength={500}
              className="sm:w-72"
            />
          </div>
          <Button size="sm" type="submit" loading={create.isPending}>
            Add category
          </Button>
        </form>

        {categories.isPending ? (
          <div className="space-y-2">
            <span className="sr-only" role="status">
              Loading categories…
            </span>
            <div className="space-y-2" aria-hidden="true">
              {[0, 1, 2].map((row) => (
                <Skeleton key={row} className="h-12 w-full rounded-[var(--radius-card)]" />
              ))}
            </div>
          </div>
        ) : categories.isError || categories.data === undefined ? (
          <Alert variant="danger">
            <AlertTitle>Could not load categories</AlertTitle>
            <AlertDescription>
              {categoriesForbidden
                ? 'Your role needs the catalog:read capability.'
                : 'Signing in again should fix it.'}
            </AlertDescription>
          </Alert>
        ) : categories.data.data.length === 0 ? (
          <EmptyState
            icon={<FolderIcon />}
            title="No categories yet"
            description="Add one with the form above to group products."
          />
        ) : (
          <ul className="divide-y divide-slate-200 rounded-[var(--radius-card)] border border-slate-200">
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
      <Input
        aria-label={`Name for ${category.name}`}
        value={name}
        onChange={(event) => setName(event.target.value)}
        maxLength={120}
        className="h-8 w-full sm:w-52"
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
        <Button size="sm" variant="danger" type="button" disabled={busy} onClick={onDelete}>
          Delete
        </Button>
      </div>
    </li>
  );
}

function FolderIcon() {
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
        d="M2.25 12.75V12a2.25 2.25 0 0 1 2.25-2.25h15A2.25 2.25 0 0 1 21.75 12v.75m-8.69-6.44-2.12-2.12a1.5 1.5 0 0 0-1.061-.44H4.5A2.25 2.25 0 0 0 2.25 6v12a2.25 2.25 0 0 0 2.25 2.25h15A2.25 2.25 0 0 0 21.75 18V9a2.25 2.25 0 0 0-2.25-2.25h-5.379a1.5 1.5 0 0 1-1.06-.44Z"
      />
    </svg>
  );
}
