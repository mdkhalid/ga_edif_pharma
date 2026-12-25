'use client';

import { useEffect, useState } from 'react';
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Label,
  PageHeader,
} from '@medichain/ui';
import { useQuery } from '@tanstack/react-query';
import { splitSaltQuery } from '@medichain/shared-utils';

import { LinkButton } from '@/components/link-button';
import { Pagination } from '@/components/pagination';
import { ProductTable, ProductTableSkeleton } from '@/features/catalog/components/product-table';
import { SALT_PAGE_SIZE, searchBySalt } from '@/features/search/api';

const DEBOUNCE_MS = 300;

/**
 * Search by salt composition — the platform's distinguishing feature.
 *
 * A buyer asks "which brands contain Paracetamol and Cetirizine", not "show me
 * brand X", so the field takes a combination. The salts echoed back under it come
 * from `splitSaltQuery`, the same parser that built every product's
 * `composition_key`, so what the buyer is shown is what the server will match on.
 *
 * Search is debounced by 300ms so the API isn't called on every keystroke.
 * The query updates on input change, and React Query refetches after the debounce.
 */
export function SaltSearchScreen() {
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState('');

  // Debounced query: updates after user stops typing for DEBOUNCE_MS
  const [debouncedQuery, setDebouncedQuery] = useState('');

  useEffect(() => {
    const timeout = setTimeout(() => setDebouncedQuery(query), DEBOUNCE_MS);
    return () => clearTimeout(timeout);
  }, [query]);

  const results = useQuery({
    queryKey: ['search', 'products', { query: debouncedQuery, page }],
    queryFn: () => searchBySalt({ q: debouncedQuery, page, pageSize: SALT_PAGE_SIZE }),
    // Enable search when there's text to search (after debounce)
    enabled: debouncedQuery.trim() !== '',
    // Debounce the refetch so it doesn't happen on every state update
    refetchOnWindowFocus: false,
  });

  const salts = splitSaltQuery(debouncedQuery);

  /**
   * The salts the server will match on, echoed back as pills.
   *
   * Nothing is shown until the debounce has fired, so the summary never
   * contradicts the results underneath it.
   */
  const saltSummary =
    debouncedQuery.trim() === '' ? null : salts.length > 0 ? (
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-slate-500">Matching all of:</span>
        {salts.map((salt) => (
          <Badge key={salt} variant="brand">
            {salt}
          </Badge>
        ))}
      </div>
    ) : (
      <Alert variant="danger" icon={<ExclamationCircleIcon />}>
        <AlertTitle>Enter at least one salt name.</AlertTitle>
      </Alert>
    );

  /** The results themselves: loading, failed, empty, or the comparison table. */
  const resultsBlock =
    debouncedQuery.trim() === '' ? null : results.isError ? (
      <Alert variant="danger" icon={<ExclamationCircleIcon />}>
        <AlertTitle>We could not load the results</AlertTitle>
        <AlertDescription>
          Your session may have ended, or the API is unavailable. Reloading the page will try
          again.
        </AlertDescription>
      </Alert>
    ) : results.data === undefined ? (
      <ProductTableSkeleton />
    ) : results.data.data.length === 0 ? (
      <EmptyState
        icon={<BeakerIcon />}
        title="No products matched those salts"
        description="Try a shorter combination, or browse the catalogue by brand name."
        action={<LinkButton href="/products">Browse the catalogue</LinkButton>}
      />
    ) : (
      <div className="space-y-4">
        <ProductTable rows={results.data.data} />
        <Pagination meta={results.data.meta} onPage={setPage} />
      </div>
    );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Search by salt"
        description="Find every product containing a combination of salts, whichever brand it is."
        actions={
          <LinkButton href="/products" variant="secondary">
            Browse catalogue
          </LinkButton>
        }
      />

      <Card variant="outlined" size="sm">
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            // Get the current input value on submit
            const input = e.currentTarget.querySelector('input') as HTMLInputElement;
            setQuery(input?.value.trim() ?? '');
            setPage(1);
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="salt-query">Salts</Label>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <Input
                id="salt-query"
                name="q"
                type="search"
                required
                value={query}
                onChange={(e) => setQuery(e.target.value.trim())}
                maxLength={300}
                placeholder="Paracetamol + Cetirizine"
              />
              <Button type="submit" leadingIcon={<SearchIcon />}>
                Search
              </Button>
            </div>
          </div>
        </form>
      </Card>

      {query === '' ? (
        <EmptyState
          icon={<BeakerIcon />}
          title="Search by salt composition"
          description={
            <>
              Separate salts with <code>+</code>, a comma, or <code>and</code>. Every product
              containing all of them comes back, and an exact composition is marked.
            </>
          }
          action={<LinkButton href="/products">Browse the catalogue</LinkButton>}
        />
      ) : (
        <div className="space-y-4">
          {saltSummary}
          {resultsBlock}
        </div>
      )}
    </div>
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

/** The flask, for the salt-composition states. */
function BeakerIcon() {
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
        d="M9.75 3.104V5.25c0 .124.04.242.108.341l6.28 9.412a1.75 1.75 0 0 1-1.328 2.6H5.19a1.75 1.75 0 0 1-1.328-2.6l6.28-9.412a.496.496 0 0 0 .108-.341V3.104M4.5 15.75h15M6.75 3.104h10.5"
      />
    </svg>
  );
}
