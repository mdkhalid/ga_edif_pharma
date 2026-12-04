import {
  buildPaymentReconciliation,
  reconciliationToCsv,
  type ReconciliationCreditNoteInput,
  type ReconciliationInvoiceInput,
  type ReconciliationPaymentInput,
} from '../../src/modules/reporting/domain/payment-reconciliation';

const PERIOD = { from: null, to: null };
const ORDER = '44444444-4444-4444-8444-444444444444';

function payment(
  events: readonly { readonly type: string; readonly amount: string; readonly at?: string }[],
): ReconciliationPaymentInput {
  return {
    orderId: ORDER,
    events: events.map((event) => ({
      type: event.type,
      amount: { toString: () => event.amount },
      createdAt: new Date(event.at ?? '2026-12-03T10:00:00.000Z'),
    })),
  };
}

function invoice(total: string, id = 'inv-1'): ReconciliationInvoiceInput {
  return {
    id,
    orderId: ORDER,
    invoiceNumber: `INV-${id}`,
    total: { toString: () => total },
  };
}

function creditNote(total: string, invoiceId: string | null): ReconciliationCreditNoteInput {
  return { invoiceId, total: { toString: () => total } };
}

describe('payment reconciliation (pure)', () => {
  it('balances a captured payment against the invoice for the same order', () => {
    const report = buildPaymentReconciliation(
      PERIOD,
      [payment([{ type: 'INTENT_CREATED', amount: '100' }, { type: 'GATEWAY_CAPTURED', amount: '100' }])],
      [invoice('100')],
      [],
    );

    expect(report.rows).toEqual([]);
    expect(report.summary).toMatchObject({
      capturedTotal: '100.00',
      invoicedTotal: '100.00',
      netDifference: '0.00',
      matchedOrderCount: 1,
      differenceCount: 0,
      balanced: true,
      orderCount: 1,
    });
  });

  it('reports a captured payment with no invoice', () => {
    const report = buildPaymentReconciliation(
      PERIOD,
      [payment([{ type: 'GATEWAY_CAPTURED', amount: '50.25' }])],
      [],
      [],
    );

    expect(report.rows).toEqual([
      expect.objectContaining({
        orderId: ORDER,
        type: 'PAYMENT_WITHOUT_INVOICE',
        paid: '50.25',
        invoiced: '0.00',
        difference: '50.25',
        paymentCount: 1,
        invoiceCount: 0,
      }),
    ]);
    expect(report.summary.balanced).toBe(false);
  });

  it('reports an issued invoice with no captured payment', () => {
    const report = buildPaymentReconciliation(PERIOD, [], [invoice('75')], []);

    expect(report.rows[0]).toMatchObject({
      type: 'INVOICE_WITHOUT_PAYMENT',
      paid: '0.00',
      invoiced: '75.00',
      difference: '-75.00',
    });
  });

  it('reports a paisa-level amount mismatch', () => {
    const report = buildPaymentReconciliation(
      PERIOD,
      [payment([{ type: 'GATEWAY_CAPTURED', amount: '100.00' }])],
      [invoice('99.99')],
      [],
    );

    expect(report.rows[0]).toMatchObject({
      type: 'AMOUNT_MISMATCH',
      difference: '0.01',
    });
    expect(report.summary.netDifference).toBe('0.01');
  });

  it('nets a completed refund against a credit note', () => {
    const report = buildPaymentReconciliation(
      PERIOD,
      [
        payment([
          { type: 'GATEWAY_CAPTURED', amount: '100' },
          { type: 'REFUND_INITIATED', amount: '100' },
          { type: 'REFUND_COMPLETED', amount: '100', at: '2026-12-04T10:00:00.000Z' },
        ]),
      ],
      [invoice('100')],
      [creditNote('100', 'inv-1')],
    );

    expect(report.rows).toEqual([]);
    expect(report.summary).toMatchObject({ capturedTotal: '0.00', invoicedTotal: '0.00', balanced: true });
  });

  it('takes the last capture and ignores a payment that never captured', () => {
    const payments: ReconciliationPaymentInput[] = [
      payment([
        { type: 'GATEWAY_CAPTURED', amount: '100', at: '2026-12-03T10:00:00.000Z' },
        { type: 'GATEWAY_CAPTURED', amount: '120', at: '2026-12-03T11:00:00.000Z' },
      ]),
      payment([{ type: 'INTENT_CREATED', amount: '999' }]),
    ];

    const report = buildPaymentReconciliation(PERIOD, payments, [invoice('120')], []);

    expect(report.summary).toMatchObject({ capturedTotal: '120.00', matchedOrderCount: 1, orderCount: 1 });
    expect(report.rows).toEqual([]);
  });

  it('sums partial invoices and ignores credit notes without an invoice', () => {
    const invoices = [
      invoice('40', 'inv-1'),
      { ...invoice('60', 'inv-2'), orderId: ORDER },
    ];
    const report = buildPaymentReconciliation(
      PERIOD,
      [payment([{ type: 'GATEWAY_CAPTURED', amount: '100' }])],
      invoices,
      [creditNote('10', null)],
    );

    expect(report.rows).toEqual([]);
    expect(report.summary).toMatchObject({ invoicedTotal: '100.00', matchedOrderCount: 1 });
  });

  it('orders the rows by order id and quotes every CSV cell', () => {
    const second = '55555555-5555-4555-8555-555555555555';
    const report = buildPaymentReconciliation(
      PERIOD,
      [],
      [
        { ...invoice('20'), orderId: second },
        invoice('10'),
      ],
      [],
    );

    expect(report.rows.map((row) => row.orderId)).toEqual([ORDER, second].sort());
    expect(reconciliationToCsv(report)).toBe(
      '"order_id","type","paid","invoiced","difference","payment_count","invoice_count"\n' +
        `"${ORDER}","INVOICE_WITHOUT_PAYMENT","0.00","10.00","-10.00","0","1"\n` +
        `"${second}","INVOICE_WITHOUT_PAYMENT","0.00","20.00","-20.00","0","1"`,
    );
  });
});
