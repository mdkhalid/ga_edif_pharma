'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Button,
  Card,
  CardHeader,
  CardTitle,
  EmptyState,
  Input,
  Label,
  PageHeader,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeadCell,
  TableRow,
  type BadgeVariant,
} from '@medichain/ui';
import { ApiError, createCatalogApi } from '@medichain/api-client';
import { Capability, ProductStatus, ScheduleClass } from '@medichain/shared-types';

import { callAuthed } from '@/features/auth/api';
import { usePermission } from '@/features/auth/use-permission';
import { CatalogueCategoriesPanel } from './catalogue-categories-panel';
import { CatalogueCreateForm } from './catalogue-create-form';
import { CatalogueImportForm } from './catalogue-import-form';
import { ProductEditDialog } from './product-edit-dialog';

const SCHEDULE_LABELS: Record<string, string> = {
  [ScheduleClass.OTC]: 'OTC',
  [ScheduleClass.H]: 'Schedule H',
  [ScheduleClass.H1]: 'Schedule H1',
  [ScheduleClass.X]: 'Schedule X',
  [ScheduleClass.NARCOTIC]: 'Narcotic',
};

const STATUS_LABELS: Record<string, string> = {
  [ProductStatus.ACTIVE]: 'Active',
  [ProductStatus.INACTIVE]: 'Inactive',
  [ProductStatus.ARCHIVED]: 'Archived',
};

/** Status colour — derived from the status, so every list agrees on it. */
const STATUS_VARIANTS: Record<string, BadgeVariant> = {
  [ProductStatus.ACTIVE]: 'success',
  [ProductStatus.INACTIVE]: 'warning',
  [ProductStatus.ARCHIVED]: 'neutral',
};

/** Selects have no shared primitive, so they borrow the Input ring and focus treatment. */
const SELECT_CLASS =
  'h-10 w-full rounded-[var(--radius-control)] bg-white px-3 text-sm text-slate-900 ring-1 ring-inset ring-slate-300 focus:outline focus:outline-2 focus:outline-offset-2 focus:outline-brand-700';

/**
 * Catalogue browse, with create and edit wired to the backend that already
 * supports both.
 *
 * The reviewer needs the read side day to day — search by name and page through the
 * list — plus the ability to add a product and to correct a price or lifecycle
 * status without leaving the screen.
 */
export function CatalogueBrowseScreen() {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [showCreate, setShowCreate] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [showCategories, setShowCategories] = useState(false);
  const [categoryId, setCategoryId] = useState('ALL');
  const [editingId, setEditingId] = useState<string | null>(null);
  const { can } = usePermission();
  const canWrite = can(Capability.CATALOG_WRITE);
  const canImport = can(Capability.CATALOG_IMPORT);

  const categories = useQuery({
    queryKey: ['catalog', 'categories', 'options'],
    queryFn: () =>
      callAuthed((client) => createCatalogApi(client).listCategories({ pageSize: 100 })),
  });

  const products = useQuery({
    queryKey: ['catalog', 'browse', search, categoryId, page],
    queryFn: () =>
      callAuthed((client) =>
        createCatalogApi(client).list({
          search: search || undefined,
          categoryId: categoryId === 'ALL' ? undefined : categoryId,
          page,
          pageSize: 25,
        }),
      ),
  });

  if (products.isPending) {
    return <CatalogueSkeleton />;
  }

  if (products.isError || products.data === undefined) {
    const forbidden = products.error instanceof ApiError && products.error.isForbidden;
    return (
      <div className="space-y-6">
        <PageHeader
          title="Catalogue"
          description="Search the catalogue, add a product, and correct a price or lifecycle status."
        />
        <Alert variant="danger" icon={<WarningIcon />}>
          <AlertTitle>Could not load the catalogue</AlertTitle>
          <AlertDescription>
            {forbidden
              ? 'Your role needs the catalog:read capability.'
              : 'Signing in again should fix it.'}
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  const pageData = products.data;
  const rows = pageData.data;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Catalogue"
        description={`${pageData.meta.total} product${pageData.meta.total === 1 ? '' : 's'} in the catalogue.`}
        actions={
          <>
            {canWrite && (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => setShowCategories((open) => !open)}
              >
                {showCategories ? 'Hide categories' : 'Categories'}
              </Button>
            )}
            {canImport && (
              <Button size="sm" variant="secondary" onClick={() => setShowImport((open) => !open)}>
                {showImport ? 'Hide import' : 'Import CSV'}
              </Button>
            )}
            {canWrite && !showCreate && (
              <Button size="sm" leadingIcon={<PlusIcon />} onClick={() => setShowCreate(true)}>
                New product
              </Button>
            )}
          </>
        }
      />

      {canWrite && showCategories && <CatalogueCategoriesPanel />}

      {canWrite && showCreate && (
        <CatalogueCreateForm
          categories={categories.data?.data ?? []}
          onDone={() => {
            setShowCreate(false);
            setPage(1);
          }}
        />
      )}

      {canImport && showImport && <CatalogueImportForm onImported={() => setPage(1)} />}

      <Card variant="outlined" size="sm">
        <div className="grid items-end gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="space-y-1.5">
            <Label htmlFor="catalog-search">Search by name</Label>
            <Input
              id="catalog-search"
              value={search}
              placeholder="e.g. Paracetamol"
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="catalog-category">Category</Label>
            <select
              id="catalog-category"
              className={SELECT_CLASS}
              value={categoryId}
              onChange={(event) => {
                setCategoryId(event.target.value);
                setPage(1);
              }}
            >
              <option value="ALL">All</option>
              {(categories.data?.data ?? []).map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </Card>

      {rows.length === 0 ? (
        <EmptyState
          icon={<PackageIcon />}
          title="No products match"
          description="Try a different name."
        />
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>Products</CardTitle>
          </CardHeader>
          <Table className="shadow-none ring-0">
            <TableHead>
              <TableRow>
                <TableHeadCell>Name</TableHeadCell>
                <TableHeadCell>Product ID</TableHeadCell>
                <TableHeadCell>Schedule</TableHeadCell>
                <TableHeadCell>Category</TableHeadCell>
                <TableHeadCell className="text-right">Price</TableHeadCell>
                <TableHeadCell>Status</TableHeadCell>
                {canWrite && <TableHeadCell>Actions</TableHeadCell>}
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.map((product) => (
                <TableRow key={product.id}>
                  <TableCell className="font-medium text-slate-900">{product.name}</TableCell>
                  <TableCell className="font-mono text-xs text-slate-500">{product.id}</TableCell>
                  <TableCell className="text-slate-500">
                    {SCHEDULE_LABELS[product.schedule] ?? product.schedule}
                  </TableCell>
                  <TableCell className="text-slate-500">
                    {product.categoryId === null
                      ? '—'
                      : (categories.data?.data.find((c) => c.id === product.categoryId)?.name ?? '—')}
                  </TableCell>
                  <TableCell className="text-right text-slate-500">
                    ₹{product.price.toString()}
                  </TableCell>
                  <TableCell>
                    <Badge variant={STATUS_VARIANTS[product.status] ?? 'neutral'}>
                      {STATUS_LABELS[product.status] ?? product.status}
                    </Badge>
                  </TableCell>
                  {canWrite && (
                    <TableCell>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => setEditingId(product.id)}
                      >
                        Edit
                      </Button>
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}

      {canWrite &&
        editingId !== null &&
        rows.length > 0 &&
        (() => {
          const product = rows.find((p) => p.id === editingId);
          if (product === undefined) return null;
          return (
            <ProductEditDialog
              product={product}
              categories={categories.data?.data ?? []}
              onClose={() => setEditingId(null)}
            />
          );
        })()}

      <div className="flex items-center justify-between text-sm text-slate-500">
        <span>
          Page {pageData.meta.page} of {pageData.meta.totalPages}
        </span>
        <div className="flex gap-2">
          <Button
            size="sm"
            variant="secondary"
            disabled={!pageData.meta.hasPrev}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            aria-label="Previous page"
          >
            Previous
          </Button>
          <Button
            size="sm"
            variant="secondary"
            disabled={!pageData.meta.hasNext}
            onClick={() => setPage((p) => p + 1)}
            aria-label="Next page"
          >
            Next
          </Button>
        </div>
      </div>
    </div>
  );
}

/**
 * A placeholder that mirrors the loaded screen — heading, filters and table rows —
 * so the page does not jump when the catalogue arrives.
 */
function CatalogueSkeleton() {
  return (
    <div className="space-y-6">
      <span className="sr-only" role="status">
        Loading the catalogue…
      </span>
      <div className="space-y-6" aria-hidden="true">
        <div className="space-y-2">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-4 w-72" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Skeleton className="h-10" />
          <Skeleton className="h-10" />
          <Skeleton className="h-10" />
        </div>
        <div className="overflow-hidden rounded-[var(--radius-card)] bg-white ring-1 ring-slate-200">
          <Skeleton className="h-10 w-full rounded-none" />
          {[0, 1, 2, 3, 4, 5].map((row) => (
            <Skeleton key={row} className="h-14 w-full rounded-none" />
          ))}
        </div>
      </div>
    </div>
  );
}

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

function PackageIcon() {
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
        d="m21 7.5-9-5.25L3 7.5m18 0-9 5.25m9-5.25v9l-9 5.25M3 7.5l9 5.25M3 7.5v9l9 5.25m0-9v9"
      />
    </svg>
  );
}

function WarningIcon() {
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
