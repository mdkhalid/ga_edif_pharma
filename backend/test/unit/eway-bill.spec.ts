import {
  EWAY_BILL_VALIDITY_DAYS,
  canGenerateEwayBill,
  ewayBillValidUntil,
  generateEwayBillNumber,
} from '../../src/modules/logistics/domain/eway-bill';

describe('e-way bill rules', () => {
  it('runs the validity window for one day from dispatch', () => {
    const dispatch = new Date('2026-12-03T09:30:00.000Z');

    expect(ewayBillValidUntil(dispatch).toISOString()).toBe('2026-12-04T09:30:00.000Z');
    expect(EWAY_BILL_VALIDITY_DAYS).toBe(1);
    // The rule reads the dispatch date; it never mutates the caller's date.
    expect(dispatch.toISOString()).toBe('2026-12-03T09:30:00.000Z');
  });

  it('allows a document only while the goods are out but not signed for', () => {
    expect(canGenerateEwayBill('DISPATCHED')).toBe(true);
    expect(canGenerateEwayBill('IN_TRANSIT')).toBe(true);
    expect(canGenerateEwayBill('OUT_FOR_DELIVERY')).toBe(true);
    expect(canGenerateEwayBill('CREATED')).toBe(false);
    expect(canGenerateEwayBill('DELIVERY_FAILED')).toBe(false);
    expect(canGenerateEwayBill('DELIVERED')).toBe(false);
    expect(canGenerateEwayBill('CANCELLED')).toBe(false);
  });

  it('always renders a 12-digit number with a non-zero leading digit', () => {
    for (const draw of [0, 0.5, 0.999999]) {
      const number = generateEwayBillNumber(() => draw);
      expect(number).toMatch(/^[1-9]\d{11}$/);
    }
    expect(generateEwayBillNumber(() => 0.5)).not.toBe(generateEwayBillNumber(() => 0.25));
  });
});
