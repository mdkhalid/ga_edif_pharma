import { MAX_IMPORT_ROWS, parseProductCsv } from '../../src/modules/catalog/application/product-import';

describe('parseProductCsv', () => {
  it('parses required and optional columns, including a quoted comma in the name', () => {
    const result = parseProductCsv(
      [
        'name,schedule,price,strength,packSize,packUnit,gstRate,saltAliases,compositionKey',
        '"Paracetamol 500mg, strip of 10",OTC,42.50,500mg,10,strip,12,Paracetamol|Acetaminophen,paracetamol',
      ].join('\n'),
    );

    expect(result.errors).toEqual([]);
    expect(result.totalRows).toBe(1);
    expect(result.rows).toEqual([
      {
        name: 'Paracetamol 500mg, strip of 10',
        schedule: 'OTC',
        price: 42.5,
        strength: '500mg',
        packSize: 10,
        packUnit: 'strip',
        gstRate: 12,
        saltAliases: ['Paracetamol', 'Acetaminophen'],
        compositionKey: 'paracetamol',
      },
    ]);
  });

  it('is case-insensitive about headers, tolerates CRLF and a BOM', () => {
    const result = parseProductCsv('\uFEFFName,SCHEDULE,Price\r\nDolo 650,OTC,30\r\n');

    expect(result.errors).toEqual([]);
    expect(result.rows[0]).toMatchObject({ name: 'Dolo 650', schedule: 'OTC', price: 30 });
  });

  it('reports a missing required column at the header', () => {
    const result = parseProductCsv('name,schedule\nDolo,OTC');

    expect(result.rows).toEqual([]);
    expect(result.errors[0]).toMatchObject({ row: 1, field: 'header', message: expect.stringContaining('price') });
  });

  it('collects every bad row with its line number instead of stopping at the first', () => {
    const result = parseProductCsv(
      ['name,schedule,price', 'Dolo,OTC,30', '', 'Bad,ZZ,30', 'NoPrice,OTC,abc'].join('\n'),
    );

    expect(result.totalRows).toBe(3);
    expect(result.rows).toHaveLength(1);
    expect(result.errors).toEqual([
      expect.objectContaining({ row: 4, field: 'schedule' }),
      expect.objectContaining({ row: 5, field: 'price' }),
    ]);
  });

  it('rejects a duplicate name in the same file', () => {
    const result = parseProductCsv(
      ['name,schedule,price', 'Dolo,OTC,30', 'dolo,OTC,31'].join('\n'),
    );

    expect(result.rows).toHaveLength(1);
    expect(result.errors).toEqual([
      expect.objectContaining({ row: 3, field: 'name', message: 'Duplicate name in this file.' }),
    ]);
  });

  it('rejects a negative optional number', () => {
    const result = parseProductCsv(
      ['name,schedule,price,gstRate', 'Dolo,OTC,30,-1'].join('\n'),
    );

    expect(result.rows).toEqual([]);
    expect(result.errors).toEqual([
      expect.objectContaining({ row: 2, field: 'gstRate' }),
    ]);
  });

  it('rejects an empty file', () => {
    expect(parseProductCsv('')).toMatchObject({
      rows: [],
      totalRows: 0,
      errors: [{ row: 0, field: 'csv', message: 'The file is empty.' }],
    });
  });

  it('caps the row count', () => {
    const lines = ['name,schedule,price'];
    for (let i = 0; i < MAX_IMPORT_ROWS + 1; i += 1) lines.push(`Product ${i},OTC,1`);

    const result = parseProductCsv(lines.join('\n'));

    expect(result.rows).toEqual([]);
    expect(result.errors[0]).toMatchObject({ row: 0, field: 'csv' });
  });
});
