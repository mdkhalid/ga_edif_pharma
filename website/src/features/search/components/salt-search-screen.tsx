'use client';

import { useEffect, useState } from 'react';
import { Button, Input, Label } from '@medichain/ui';
import { useQuery } from '@tanstack/react-query';
import { splitSaltQuery } from '@medichain/shared-utils';
import { Notice } from '@/components/notice';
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
  const result = results.data;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Search by salt</h1>
        <p className="text-sm text-slate-500">
          Find every product containing a combination of salts, whichever brand it is.
        </p>
      </div>

      <form
        className="space-y-1"
        onSubmit={(e) => {
          e.preventDefault();
          // Get the current input value on submit
          const input = e.currentTarget.querySelector('input') as HTMLInputElement;
          setQuery(input?.value.trim() ?? '');
          setPage(1);
        }}
      >
        <Label htmlFor="salt-query">Salts</Label>
        <div className="flex items-end gap-3">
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
          <Button type="submit">Search</Button>
        </div>
      </form>
      {query === '' ? (
        <p className="text-xs text-slate-500">
          Separate salts with <code>+</code>, a comma, or <code>and</code>.
        </p>
      ) : salts.length > 0 ? (
        <p className="text-xs text-slate-500">Matching all of: {salts.join(' + ')}</p>
      ) : (
        <p className="text-xs text-danger-500">Enter at least one salt name.</p>
      )}
    </div>
  );
}