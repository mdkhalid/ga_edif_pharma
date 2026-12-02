'use client';

import { useState } from 'react';
import { ApiError, createCatalogApi } from '@medichain/api-client';
import { Button, Card, CardDescription, CardHeader, CardTitle } from '@medichain/ui';
import type { ImportProductsResult } from '@medichain/shared-types';

import { callAuthed } from '@/features/auth/api';

const TEMPLATE =
  'name,schedule,price,strength,packSize,packUnit,gstRate,saltAliases,compositionKey\n' +
  'Paracetamol 500mg strip of 10,OTC,42.50,500mg,10,strip,12,Paracetamol|Acetaminophen,paracetamol';

/**
 * Catalogue CSV import with a dry run.
 *
 * The dry run and the apply share the server's parser, so the preview is exactly
 * what would be written. An apply with any error writes nothing; the operator
 * fixes the file and retries instead of reconciling a partial import.
 */
export function CatalogueImportForm({ onImported }: { onImported: () => void }) {
  const [csv, setCsv] = useState('');
  const [result, setResult] = useState<ImportProductsResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<'dry' | 'apply' | null>(null);

  async function run(dryRun: boolean): Promise<void> {
    if (csv.trim() === '') {
      setError('Paste a CSV or choose a file first.');
      return;
    }
    setBusy(dryRun ? 'dry' : 'apply');
    setError(null);
    try {
      const outcome = await callAuthed((client) =>
        createCatalogApi(client).importProducts({ csv, dryRun }),
      );
      setResult(outcome);
      if (!dryRun && outcome.created > 0) onImported();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'The import failed.');
    } finally {
      setBusy(null);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Import CSV</CardTitle>
        <CardDescription>
          Required columns: name, schedule, price. Optional: strength, packSize, packUnit, hsnCode,
          gstRate, compositionKey, saltAliases (pipe-separated). At most 500 rows; one bad row
          rejects the whole file.
        </CardDescription>
      </CardHeader>

      <div className="space-y-3 px-6 pb-6">
        <div className="flex flex-wrap items-center gap-3">
          <input
            type="file"
            accept=".csv,text/csv"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file !== undefined) {
                void file.text().then(setCsv);
              }
            }}
            className="text-sm"
          />
          <Button size="sm" variant="secondary" type="button" onClick={() => setCsv(TEMPLATE)}>
            Use template
          </Button>
        </div>

        <textarea
          aria-label="Product CSV"
          value={csv}
          onChange={(event) => setCsv(event.target.value)}
          rows={8}
          spellCheck={false}
          placeholder={TEMPLATE}
          className="w-full rounded-[var(--radius-control)] border border-slate-300 bg-white p-3 font-mono text-xs"
        />

        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="secondary"
            type="button"
            disabled={busy !== null}
            onClick={() => void run(true)}
          >
            {busy === 'dry' ? 'Validating…' : 'Dry run'}
          </Button>
          <Button
            size="sm"
            type="button"
            disabled={busy !== null}
            onClick={() => void run(false)}
          >
            {busy === 'apply' ? 'Importing…' : 'Apply import'}
          </Button>
        </div>

        {error !== null ? (
          <p className="text-sm text-red-600">{error}</p>
        ) : null}

        {result !== null ? (
          <div className="space-y-2">
            <p className="text-sm text-slate-600">
              {result.dryRun ? 'Dry run: ' : 'Applied: '}
              {result.validRows} of {result.totalRows} rows valid
              {result.dryRun ? '' : `, ${result.created} created`}.
            </p>
            {result.errors.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full rounded border border-slate-200 text-sm">
                  <thead>
                    <tr className="bg-slate-50 text-left">
                      <th className="p-2">Line</th>
                      <th className="p-2">Field</th>
                      <th className="p-2">Problem</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.errors.map((issue, index) => (
                      <tr key={`${issue.row}:${issue.field}:${index}`} className="border-t border-slate-200">
                        <td className="p-2 font-mono text-xs">{issue.row === 0 ? 'file' : issue.row}</td>
                        <td className="p-2 font-mono text-xs">{issue.field}</td>
                        <td className="p-2 text-slate-600">{issue.message}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </Card>
  );
}
