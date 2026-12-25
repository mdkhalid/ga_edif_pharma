'use client';

import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { ApiError, createPricingApi } from '@medichain/api-client';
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
  PageHeader,
  StatTile,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeadCell,
  TableRow,
} from '@medichain/ui';
import type { PriceSimulationLineInput, PriceSimulationResult } from '@medichain/shared-types';

import { callAuthed } from '@/features/auth/api';

interface LineDraft {
  productId: string;
  categoryId: string;
  quantity: string;
  baseUnitPrice: string;
}

const emptyLine: LineDraft = { productId: '', categoryId: '', quantity: '1', baseUnitPrice: '' };

function formatMoney(value: string): string {
  return new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  }).format(Number(value));
}

/**
 * Pricing simulator (B2, read-only).
 *
 * Runs the same engine the cart and invoice use against the supplied base
 * prices, with the organisation's real price-list overrides, and shows the
 * priced lines and totals. Nothing is written: the only thing that can follow
 * is placing an order, which is a different capability and a different slice.
 * The API is the authority on `pricing:read`; this screen simply avoids a call
 * that would 403.
 */
export function PricingSimulatorScreen() {
  const [organisationId, setOrganisationId] = useState('');
  const [asOf, setAsOf] = useState('');
  const [lines, setLines] = useState<LineDraft[]>([{ ...emptyLine }]);

  const mutation = useMutation({
    mutationFn: (request: {
      organisationId: string;
      asOf?: string;
      lines: PriceSimulationLineInput[];
    }) =>
      callAuthed((client) => createPricingApi(client).simulate(request)),
  });

  function updateLine(index: number, field: keyof LineDraft, value: string) {
    setLines((current) =>
      current.map((line, i) => (i === index ? { ...line, [field]: value } : line)),
    );
  }

  function addLine() {
    setLines((current) => [...current, { ...emptyLine }]);
  }

  function removeLine(index: number) {
    setLines((current) => current.filter((_, i) => i !== index));
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const payload = {
      organisationId: organisationId.trim(),
      asOf: asOf === '' ? undefined : `${asOf}T00:00:00.000Z`,
      lines: lines
        .filter((line) => line.productId.trim() !== '' && line.baseUnitPrice.trim() !== '')
        .map((line) => ({
          productId: line.productId.trim(),
          categoryId: line.categoryId.trim() === '' ? undefined : line.categoryId.trim(),
          quantity: line.quantity.trim() === '' ? '1' : line.quantity.trim(),
          baseUnitPrice: line.baseUnitPrice.trim(),
        })),
    };
    if (payload.lines.length === 0) return;
    mutation.mutate(payload);
  }

  const result = mutation.data as PriceSimulationResult | undefined;
  const forbidden = mutation.error instanceof ApiError && mutation.error.isForbidden;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Pricing simulator"
        description="Preview what the engine will charge for a set of lines before an order is placed. Totals are exact decimals; the formatting below is for display only."
      />

      <form className="space-y-4" onSubmit={submit}>
        <Card variant="outlined" size="sm">
          <div className="grid items-end gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="sim-org">Organisation id</Label>
              <Input
                id="sim-org"
                value={organisationId}
                onChange={(event) => setOrganisationId(event.target.value)}
                placeholder="UUID"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="sim-asof">As of</Label>
              <Input
                id="sim-asof"
                type="date"
                value={asOf}
                onChange={(event) => setAsOf(event.target.value)}
              />
            </div>
          </div>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Lines</CardTitle>
            <CardDescription>Add one row per product</CardDescription>
          </CardHeader>
          <div className="space-y-3">
            {lines.map((line, index) => (
              <div key={index} className="flex flex-wrap items-end gap-2">
                <Input
                  aria-label={`Product id (line ${index + 1})`}
                  value={line.productId}
                  onChange={(event) => updateLine(index, 'productId', event.target.value)}
                  placeholder="Product id"
                  className="w-full sm:w-48"
                />
                <Input
                  aria-label={`Category id (line ${index + 1})`}
                  value={line.categoryId}
                  onChange={(event) => updateLine(index, 'categoryId', event.target.value)}
                  placeholder="Category id (optional)"
                  className="w-full sm:w-48"
                />
                <Input
                  aria-label={`Quantity (line ${index + 1})`}
                  value={line.quantity}
                  onChange={(event) => updateLine(index, 'quantity', event.target.value)}
                  placeholder="Qty"
                  className="w-full sm:w-20"
                />
                <Input
                  aria-label={`Base price (line ${index + 1})`}
                  value={line.baseUnitPrice}
                  onChange={(event) => updateLine(index, 'baseUnitPrice', event.target.value)}
                  placeholder="Base price"
                  className="w-full sm:w-28"
                />
                <Button
                  size="sm"
                  variant="secondary"
                  type="button"
                  onClick={() => removeLine(index)}
                  disabled={lines.length === 1}
                >
                  Remove
                </Button>
              </div>
            ))}
            <Button size="sm" variant="secondary" type="button" onClick={addLine}>
              Add line
            </Button>
          </div>
        </Card>

        <Button size="sm" type="submit" loading={mutation.isPending}>
          {mutation.isPending ? 'Simulating…' : 'Simulate'}
        </Button>

        {mutation.isError ? (
          <Alert variant="danger">
            <AlertTitle>Could not simulate</AlertTitle>
            <AlertDescription>
              {forbidden
                ? 'Your role needs the pricing:read capability.'
                : 'Check the inputs above; signing in again may also fix it.'}
            </AlertDescription>
          </Alert>
        ) : null}
      </form>

      {result ? <SimulationResult result={result} /> : null}
    </div>
  );
}

function SimulationResult({ result }: { result: PriceSimulationResult }) {
  return (
    <div className="space-y-4">
      <Table>
        <TableHead>
          <TableRow>
            <TableHeadCell>Product</TableHeadCell>
            <TableHeadCell className="text-right">Qty</TableHeadCell>
            <TableHeadCell className="text-right">Base unit</TableHeadCell>
            <TableHeadCell className="text-right">Effective unit</TableHeadCell>
            <TableHeadCell className="text-right">Discount</TableHeadCell>
            <TableHeadCell className="text-right">Line total</TableHeadCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {result.lines.map((line, index) => (
            <TableRow key={index}>
              <TableCell className="font-mono text-xs text-slate-900">{line.productId}</TableCell>
              <TableCell className="text-right text-slate-700">{line.quantity}</TableCell>
              <TableCell className="text-right text-slate-500">
                {formatMoney(line.baseUnitPrice)}
              </TableCell>
              <TableCell className="text-right text-slate-500">
                {formatMoney(line.effectiveUnitPrice)}
              </TableCell>
              <TableCell className="text-right text-slate-500">
                {formatMoney(line.discountTotal)}
              </TableCell>
              <TableCell className="text-right font-medium text-slate-900">
                {formatMoney(line.lineTotal)}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile label="Subtotal" value={formatMoney(result.subtotal)} />
        <StatTile label="Discount" value={formatMoney(result.totalDiscount)} />
        {result.orderDiscount !== undefined ? (
          <StatTile label="Order discount" value={formatMoney(result.orderDiscount)} />
        ) : null}
        <StatTile label="Grand total" value={formatMoney(result.grandTotal)} />
      </div>
    </div>
  );
}
