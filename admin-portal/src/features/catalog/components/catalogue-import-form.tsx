'use client';

import { useState } from 'react';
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
  Label,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeadCell,
  TableRow,
} from '@medichain/ui';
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

      <div className="space-y-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="catalogue-import-file">CSV file</Label>
            <input
              id="catalogue-import-file"
              type="file"
              accept=".csv,text/csv"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file !== undefined) {
                  void file.text().then(setCsv);
                }
              }}
              className="block text-sm text-slate-700 file:mr-3 file:rounded-[var(--radius-control)] file:border-0 file:bg-slate-100 file:px-3 file:py-2 file:text-sm file:font-medium file:text-slate-700 hover:file:bg-slate-200"
            />
          </div>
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
          className="w-full rounded-[var(--radius-control)] bg-white p-3 font-mono text-xs text-slate-900 ring-1 ring-inset ring-slate-300 focus:outline focus:outline-2 focus:outline-offset-2 focus:outline-brand-700"
        />

        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="secondary"
            type="button"
            loading={busy === 'dry'}
            disabled={busy !== null}
            onClick={() => void run(true)}
          >
            {busy === 'dry' ? 'Validating…' : 'Dry run'}
          </Button>
          <Button
            size="sm"
            type="button"
            loading={busy === 'apply'}
            disabled={busy !== null}
            onClick={() => void run(false)}
          >
            {busy === 'apply' ? 'Importing…' : 'Apply import'}
          </Button>
        </div>

        {error !== null ? (
          <Alert variant="danger">
            <AlertTitle>The import did not run</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}

        {result !== null ? (
          <div className="space-y-3">
            <Alert variant={result.errors.length > 0 ? 'warning' : 'success'}>
              <AlertTitle>{result.dryRun ? 'Dry run result' : 'Import result'}</AlertTitle>
              <AlertDescription>
                {result.dryRun ? 'Dry run: ' : 'Applied: '}
                {result.validRows} of {result.totalRows} rows valid
                {result.dryRun ? '' : `, ${result.created} created`}.
              </AlertDescription>
            </Alert>
            {result.errors.length > 0 ? (
              <Table className="shadow-none ring-0">
                <TableHead>
                  <TableRow>
                    <TableHeadCell className="text-right">Line</TableHeadCell>
                    <TableHeadCell>Field</TableHeadCell>
                    <TableHeadCell>Problem</TableHeadCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {result.errors.map((issue, index) => (
                    <TableRow key={`${issue.row}:${issue.field}:${index}`}>
                      <TableCell className="text-right font-mono text-xs">
                        {issue.row === 0 ? 'file' : issue.row}
                      </TableCell>
                      <TableCell className="font-mono text-xs">{issue.field}</TableCell>
                      <TableCell className="text-slate-500">{issue.message}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : null}
          </div>
        ) : null}
      </div>
    </Card>
  );
}
