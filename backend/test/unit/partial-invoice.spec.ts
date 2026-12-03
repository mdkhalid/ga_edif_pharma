import {
  allocatePartialInvoice,
  PartialInvoiceError,
  type PartialOrderItem,
} from '../../src/modules/invoicing/domain/partial-invoice';

const ITEM = (productId: string, orderedQuantity: string, netTaxable: string): PartialOrderItem => ({
  productId,
  orderedQuantity,
  netTaxable,
});

function sumTaxable(lines: readonly { taxableValue: string }[]): string {
  return lines
    .reduce((acc, line) => acc + Math.round(Number(line.taxableValue) * 100), 0)
    .toString();
}

describe('allocatePartialInvoice', () => {
  it('invoices the whole order when nothing is invoiced yet', () => {
    const lines = allocatePartialInvoice(
      [ITEM('p1', '10', '900.00')],
      new Map(),
      [{ productId: 'p1', quantity: '10' }],
    );

    expect(lines).toEqual([
      {
        productId: 'p1',
        quantity: '10',
        taxableValue: '900.00',
        orderedQuantity: '10',
        orderedTaxable: '900.00',
      },
    ]);
  });

  it('splits one line across two invoices so the taxable values sum exactly', () => {
    const already = new Map<string, { quantity: string; taxable: string }>();
    const first = allocatePartialInvoice([ITEM('p1', '3', '100.00')], already, [
      { productId: 'p1', quantity: '1' },
    ]);

    // 100 / 3 does not terminate; the first slice is rounded to the paisa.
    expect(first[0]?.taxableValue).toBe('33.33');

    already.set('p1', {
      quantity: first[0]?.quantity ?? '0',
      taxable: first[0]?.taxableValue ?? '0',
    });
    const second = allocatePartialInvoice([ITEM('p1', '3', '100.00')], already, [
      { productId: 'p1', quantity: '2' },
    ]);

    // The final slice takes the exact remainder, so 33.33 + 66.67 = 100.00.
    expect(second[0]?.taxableValue).toBe('66.67');
    expect(
      Number(first[0]?.taxableValue) + Number(second[0]?.taxableValue),
    ).toBeCloseTo(100, 2);
  });

  it('keeps each product independent and sums each to its own net taxable', () => {
    const items = [ITEM('p1', '10', '500.00'), ITEM('p2', '4', '200.00')];
    const first = allocatePartialInvoice(items, new Map(), [
      { productId: 'p1', quantity: '7' },
      { productId: 'p2', quantity: '1' },
    ]);
    const already = new Map(
      first.map((line) => [line.productId, { quantity: line.quantity, taxable: line.taxableValue }]),
    );
    const second = allocatePartialInvoice(items, already, [
      { productId: 'p1', quantity: '3' },
      { productId: 'p2', quantity: '3' },
    ]);

    expect(Number(first[0]?.taxableValue) + Number(second[0]?.taxableValue)).toBeCloseTo(500, 2);
    expect(Number(first[1]?.taxableValue) + Number(second[1]?.taxableValue)).toBeCloseTo(200, 2);
    expect(sumTaxable([...first, ...second])).toBe('70000');
  });

  it('refuses more than what remains uninvoiced', () => {
    const already = new Map([['p1', { quantity: '7', taxable: '70.00' }]]);

    expect(() =>
      allocatePartialInvoice([ITEM('p1', '10', '100.00')], already, [
        { productId: 'p1', quantity: '4' },
      ]),
    ).toThrow(PartialInvoiceError);
  });

  it('refuses a product that is not on the order', () => {
    expect(() =>
      allocatePartialInvoice([ITEM('p1', '10', '100.00')], new Map(), [
        { productId: 'p9', quantity: '1' },
      ]),
    ).toThrow(PartialInvoiceError);
  });

  it('refuses a zero quantity and a duplicate product', () => {
    const items = [ITEM('p1', '10', '100.00')];

    expect(() =>
      allocatePartialInvoice(items, new Map(), [{ productId: 'p1', quantity: '0' }]),
    ).toThrow(PartialInvoiceError);

    expect(() =>
      allocatePartialInvoice(items, new Map(), [
        { productId: 'p1', quantity: '1' },
        { productId: 'p1', quantity: '1' },
      ]),
    ).toThrow(PartialInvoiceError);
  });

  it('allocates proportionally across many slices and still lands exactly', () => {
    const items = [ITEM('p1', '7', '123.45')];
    const already = new Map<string, { quantity: string; taxable: string }>();
    let invoiced = 0;
    let remaining = 7;

    // Invoice one unit at a time; the last one must absorb every rounding.
    for (let i = 0; i < 7; i += 1) {
      const line = allocatePartialInvoice(items, already, [
        { productId: 'p1', quantity: '1' },
      ])[0]!;
      invoiced += Math.round(Number(line.taxableValue) * 100);
      remaining -= 1;
      already.set('p1', { quantity: String(7 - remaining), taxable: (invoiced / 100).toFixed(2) });
    }

    expect(remaining).toBe(0);
    expect(invoiced).toBe(12345);
  });
});
