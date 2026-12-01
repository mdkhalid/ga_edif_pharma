'use client';

import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { ApiError, createPricingApi } from '@medichain/api-client';
import { Button, Card, CardDescription, CardHeader, CardTitle } from '@medichain/ui';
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
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Pricing simulator</h1>
        <p className="mt-1 text-sm text-slate-500">
          Preview what the engine will charge for a set of lines before an order is placed.
          Totals are exact decimals; the formatting below is for display only.
        </p>
      </div>

      <form className="space-y-4" onSubmit={submit}>
        <div className="flex flex-wrap items-end gap-4">
          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-slate-700" htmlFor="sim-org">
              Organisation id
            </label>
            <input
              id="sim-org"
              value={organisationId}
              onChange={(event) => setOrganisationId(event.target.value)}
              placeholder="UUID"
              className="h-10 w-72 rounded-[var(--radius-control)] border border-slate-300 bg-white px-3 text-sm"
            />
          </div>
          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-slate-700" htmlFor="sim-asof">
              As of
            </label>
            <input
              id="sim-asof"
              type="date"
              value={asOf}
              onChange={(event) => setAsOf(event.target.value)}
              className="h-10 rounded-[var(--radius-control)] border border-slate-300 bg-white px-3 text-sm"
            />
          </div>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Lines</CardTitle>
            <CardDescription>Add one row per product</CardDescription>
          </CardHeader>
          <div className="space-y-3 px-6 pb-6">
            {lines.map((line, index) => (
              <div key={index} className="flex flex-wrap items-end gap-2">
                <input
                  value={line.productId}
                  onChange={(event) => updateLine(index, 'productId', event.target.value)}
                  placeholder="Product id"
                  className="h-10 w-48 rounded-[var(--radius-control)] border border-slate-300 bg-white px-3 text-sm"
                />
                <input
                  value={line.categoryId}
                  onChange={(event) => updateLine(index, 'categoryId', event.target.value)}
                  placeholder="Category id (optional)"
                  className="h-10 w-48 rounded-[var(--radius-control)] border border-slate-300 bg-white px-3 text-sm"
                />
                <input
                  value={line.quantity}
                  onChange={(event) => updateLine(index, 'quantity', event.target.value)}
                  placeholder="Qty"
                  className="h-10 w-20 rounded-[var(--radius-control)] border border-slate-300 bg-white px-3 text-sm"
                />
                <input
                  value={line.baseUnitPrice}
                  onChange={(event) => updateLine(index, 'baseUnitPrice', event.target.value)}
                  placeholder="Base price"
                  className="h-10 w-28 rounded-[var(--radius-control)] border border-slate-300 bg-white px-3 text-sm"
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

        <Button size="sm" type="submit" disabled={mutation.isPending}>
          {mutation.isPending ? 'Simulating…' : 'Simulate'}
        </Button>

        {mutation.isError ? (
          <Card>
            <CardHeader>
              <CardTitle>Could not simulate</CardTitle>
              <CardDescription>
                {forbidden
                  ? 'Your role needs the pricing:read capability.'
                  : 'Check the inputs above; signing in again may also fix it.'}
              </CardDescription>
            </CardHeader>
          </Card>
        ) : null}
      </form>

      {result ? <SimulationResult result={result} /> : null}
    </div>
  );
}

function SimulationResult({ result }: { result: PriceSimulationResult }) {
  return (
    <div className="space-y-4">
      <Card>
        <div className="overflow-x-auto">
          <table className="w-full rounded border border-slate-200 text-sm">
            <thead>
              <tr className="bg-slate-50 text-left">
                <th className="p-3">Product</th>
                <th className="p-3">Qty</th>
                <th className="p-3">Base unit</th>
                <th className="p-3">Effective unit</th>
                <th className="p-3">Discount</th>
                <th className="p-3">Line total</th>
              </tr>
            </thead>
            <tbody>
              {result.lines.map((line, index) => (
                <tr key={index} className="border-t border-slate-200">
                  <td className="p-3 font-mono text-xs text-slate-900">{line.productId}</td>
                  <td className="p-3 text-slate-700">{line.quantity}</td>
                  <td className="p-3 text-slate-500">{formatMoney(line.baseUnitPrice)}</td>
                  <td className="p-3 text-slate-500">{formatMoney(line.effectiveUnitPrice)}</td>
                  <td className="p-3 text-slate-500">{formatMoney(line.discountTotal)}</td>
                  <td className="p-3 font-medium text-slate-900">{formatMoney(line.lineTotal)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="grid gap-4 md:grid-cols-4">
        <Metric label="Subtotal" value={formatMoney(result.subtotal)} />
        <Metric label="Discount" value={formatMoney(result.totalDiscount)} />
        {result.orderDiscount !== undefined ? (
          <Metric label="Order discount" value={formatMoney(result.orderDiscount)} />
        ) : null}
        <Metric label="Grand total" value={formatMoney(result.grandTotal)} />
      </div>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <Card>
      <CardHeader>
        <CardDescription>{label}</CardDescription>
      </CardHeader>
      <p className="px-6 pb-6 text-xl font-semibold text-slate-900">{value}</p>
    </Card>
  );
}
