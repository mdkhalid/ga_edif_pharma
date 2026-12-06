/**
 * Contract tests at the endpoint seam: the shape of the request that goes on
 * the wire and the shape of the response that reaches the screen.
 *
 * These use the real `openapi-fetch` client with an injected fetch, so path
 * substitution, query serialisation, headers and body parsing behave exactly as
 * they do in the website, admin portal and mobile app.
 */
import {
  createAdminAiApi,
  createAuditApi,
  createCatalogApi,
  createCreditApi,
  createInvoicesApi,
  createOrdersApi,
  createPaymentsApi,
  createPriceListsApi,
  createPrescriptionsApi,
  createSchemesApi,
  createSearchApi,
  createStockApi,
  createUsersApi,
  createRolesApi,
  createReportsApi,
  createJobsApi,
  createPricingApi,
  createReturnsApi,
  createLogisticsApi,
  createSupportApi,
  ApiError,
  type MediChainClient,
} from '../src';

import {
  createHarness,
  emptyResponse,
  jsonResponse,
  pageBody,
  PAGE_META,
  problemResponse,
} from './support/fetch';

interface PageLike {
  readonly data: readonly unknown[];
  readonly meta: unknown;
}

const pagedRoutes: ReadonlyArray<{
  readonly name: string;
  readonly path: string;
  readonly list: (client: MediChainClient) => Promise<PageLike>;
}> = [
  { name: 'catalog.list', path: '/api/v1/catalog/products', list: (c) => createCatalogApi(c).list() },
  { name: 'orders.list', path: '/api/v1/orders', list: (c) => createOrdersApi(c).list() },
  { name: 'invoices.list', path: '/api/v1/invoices', list: (c) => createInvoicesApi(c).list() },
  { name: 'schemes.list', path: '/api/v1/schemes', list: (c) => createSchemesApi(c).list() },
  {
    name: 'search.products',
    path: '/api/v1/search/products',
    list: (c) => createSearchApi(c).products({ q: 'Paracetamol' }),
  },
  { name: 'priceLists.list', path: '/api/v1/price-lists', list: (c) => createPriceListsApi(c).list() },
  { name: 'stock.list', path: '/api/v1/inventory/stock', list: (c) => createStockApi(c).list() },
  { name: 'credit.list', path: '/api/v1/credit/summary', list: (c) => createCreditApi(c).list() },
  {
    name: 'prescriptions.list',
    path: '/api/v1/prescriptions',
    list: (c) => createPrescriptionsApi(c).list(),
  },
  {
    name: 'payments.list',
    path: '/api/v1/payments',
    list: (c) => createPaymentsApi(c).list(),
  },
  { name: 'audit.list', path: '/api/v1/audit/logs', list: (c) => createAuditApi(c).list() },
  { name: 'users.list', path: '/api/v1/users', list: (c) => createUsersApi(c).list() },
  { name: 'roles.list', path: '/api/v1/roles', list: (c) => createRolesApi(c).list() },
  { name: 'jobs.list', path: '/api/v1/jobs', list: (c) => createJobsApi(c).list() },
  { name: 'returns.list', path: '/api/v1/returns', list: (c) => createReturnsApi(c).list() },
  {
    name: 'logistics.list',
    path: '/api/v1/logistics/shipments',
    list: (c) => createLogisticsApi(c).list(),
  },
  {
    name: 'logistics.mine',
    path: '/api/v1/logistics/shipments/mine',
    list: (c) => createLogisticsApi(c).mine(),
  },
  {
    name: 'support.list',
    path: '/api/v1/support/tickets',
    list: (c) => createSupportApi(c).list(),
  },
];

describe('paged endpoints', () => {
  it.each(pagedRoutes)('$name keeps meta and reads $path', async ({ path, list }) => {
    const harness = createHarness(() => jsonResponse(pageBody()));
    const page = await list(harness.client);

    expect(page.data).toEqual([{ id: 'row-1' }]);
    expect(page.meta).toEqual(PAGE_META);
    expect(harness.requests[0]?.method).toBe('GET');
    expect(harness.requests[0]?.url.pathname).toBe(path);
  });

  it('serialises page options into the query string', async () => {
    const harness = createHarness(() => jsonResponse(pageBody()));
    await createCatalogApi(harness.client).list({
      page: 2,
      pageSize: 1,
      search: 'dolo',
      schedule: 'OTC',
    });

    const url = harness.requests[0]?.url;
    expect(url?.searchParams.get('page')).toBe('2');
    expect(url?.searchParams.get('pageSize')).toBe('1');
    expect(url?.searchParams.get('search')).toBe('dolo');
    expect(url?.searchParams.get('schedule')).toBe('OTC');
  });

  it('sends only buyer-safe filters to the shipment tracking route', async () => {
    const harness = createHarness(() => jsonResponse(pageBody()));
    await createLogisticsApi(harness.client).mine({
      status: 'DISPATCHED',
      trackingNumber: 'AWB1',
      page: 2,
    });

    const url = harness.requests[0]?.url;
    expect(url?.pathname).toBe('/api/v1/logistics/shipments/mine');
    expect(url?.searchParams.get('status')).toBe('DISPATCHED');
    expect(url?.searchParams.get('trackingNumber')).toBe('AWB1');
    expect(url?.searchParams.get('page')).toBe('2');
    expect(url?.searchParams.has('organisationId')).toBe(false);
  });

  it('serialises every audit filter the viewer offers', async () => {    const harness = createHarness(() => jsonResponse(pageBody()));
    await createAuditApi(harness.client).list({
      action: 'auth.login.failed',
      entity: 'Order',
      outcome: 'FAILURE',
      actorId: '22222222-2222-2222-2222-222222222222',
      correlationId: 'corr-1',
      page: 2,
      pageSize: 10,
    });

    const url = harness.requests[0]?.url;
    expect(url?.pathname).toBe('/api/v1/audit/logs');
    expect(url?.searchParams.get('action')).toBe('auth.login.failed');
    expect(url?.searchParams.get('entity')).toBe('Order');
    expect(url?.searchParams.get('outcome')).toBe('FAILURE');
    expect(url?.searchParams.get('actorId')).toBe('22222222-2222-2222-2222-222222222222');
    expect(url?.searchParams.get('correlationId')).toBe('corr-1');
    expect(url?.searchParams.get('page')).toBe('2');
    expect(url?.searchParams.get('pageSize')).toBe('10');
  });

  it('serialises every users and roles filter the viewer offers', async () => {
    const users = createHarness(() => jsonResponse(pageBody()));
    await createUsersApi(users.client).list({
      search: 'asha',
      status: 'ACTIVE',
      role: 'PHARMACIST',
      organisationId: '22222222-2222-2222-2222-222222222222',
      page: 2,
      pageSize: 10,
    });

    const userUrl = users.requests[0]?.url;
    expect(userUrl?.pathname).toBe('/api/v1/users');
    expect(userUrl?.searchParams.get('search')).toBe('asha');
    expect(userUrl?.searchParams.get('status')).toBe('ACTIVE');
    expect(userUrl?.searchParams.get('role')).toBe('PHARMACIST');
    expect(userUrl?.searchParams.get('organisationId')).toBe(
      '22222222-2222-2222-2222-222222222222',
    );
    expect(userUrl?.searchParams.get('page')).toBe('2');
    expect(userUrl?.searchParams.get('pageSize')).toBe('10');

    const roles = createHarness(() => jsonResponse(pageBody()));
    await createRolesApi(roles.client).list({ search: 'manager', page: 3, pageSize: 5 });

    const roleUrl = roles.requests[0]?.url;
    expect(roleUrl?.pathname).toBe('/api/v1/roles');
    expect(roleUrl?.searchParams.get('search')).toBe('manager');
    expect(roleUrl?.searchParams.get('page')).toBe('3');
    expect(roleUrl?.searchParams.get('pageSize')).toBe('5');
  });

  it('serialises every job filter the viewer offers', async () => {
    const harness = createHarness(() => jsonResponse(pageBody()));
    await createJobsApi(harness.client).list({
      status: 'DEAD',
      eventType: 'order.placed',
      aggregateType: 'CustomerOrder',
      page: 2,
      pageSize: 10,
    });

    const url = harness.requests[0]?.url;
    expect(url?.pathname).toBe('/api/v1/jobs');
    expect(url?.searchParams.get('status')).toBe('DEAD');
    expect(url?.searchParams.get('eventType')).toBe('order.placed');
    expect(url?.searchParams.get('aggregateType')).toBe('CustomerOrder');
    expect(url?.searchParams.get('page')).toBe('2');
    expect(url?.searchParams.get('pageSize')).toBe('10');
  });

  it('serialises every return filter the viewer offers', async () => {
    const harness = createHarness(() => jsonResponse(pageBody()));
    await createReturnsApi(harness.client).list({
      status: 'REQUESTED',
      organisationId: '22222222-2222-2222-2222-222222222222',
      reason: 'DAMAGED',
      page: 2,
      pageSize: 10,
    });

    const url = harness.requests[0]?.url;
    expect(url?.pathname).toBe('/api/v1/returns');
    expect(url?.searchParams.get('status')).toBe('REQUESTED');
    expect(url?.searchParams.get('organisationId')).toBe('22222222-2222-2222-2222-222222222222');
    expect(url?.searchParams.get('reason')).toBe('DAMAGED');
    expect(url?.searchParams.get('page')).toBe('2');
    expect(url?.searchParams.get('pageSize')).toBe('10');
  });

  it('serialises every shipment filter the viewer offers', async () => {
    const harness = createHarness(() => jsonResponse(pageBody()));
    await createLogisticsApi(harness.client).list({
      status: 'DISPATCHED',
      organisationId: '22222222-2222-2222-2222-222222222222',
      orderId: '44444444-4444-4444-4444-444444444444',
      trackingNumber: 'AWB123',
      page: 2,
      pageSize: 10,
    });

    const url = harness.requests[0]?.url;
    expect(url?.pathname).toBe('/api/v1/logistics/shipments');
    expect(url?.searchParams.get('status')).toBe('DISPATCHED');
    expect(url?.searchParams.get('organisationId')).toBe('22222222-2222-2222-2222-222222222222');
    expect(url?.searchParams.get('orderId')).toBe('44444444-4444-4444-4444-444444444444');
    expect(url?.searchParams.get('trackingNumber')).toBe('AWB123');
    expect(url?.searchParams.get('page')).toBe('2');
    expect(url?.searchParams.get('pageSize')).toBe('10');
  });

  it('serialises every support-ticket filter the viewer offers', async () => {
    const harness = createHarness(() => jsonResponse(pageBody()));
    await createSupportApi(harness.client).list({
      status: 'OPEN',
      priority: 'HIGH',
      category: 'DELIVERY',
      organisationId: '22222222-2222-2222-2222-222222222222',
      orderId: '44444444-4444-4444-4444-444444444444',
      assigneeId: '55555555-5555-5555-5555-555555555555',
      subject: 'short',
      page: 2,
      pageSize: 10,
    });

    const url = harness.requests[0]?.url;
    expect(url?.pathname).toBe('/api/v1/support/tickets');
    expect(url?.searchParams.get('status')).toBe('OPEN');
    expect(url?.searchParams.get('priority')).toBe('HIGH');
    expect(url?.searchParams.get('category')).toBe('DELIVERY');
    expect(url?.searchParams.get('organisationId')).toBe('22222222-2222-2222-2222-222222222222');
    expect(url?.searchParams.get('orderId')).toBe('44444444-4444-4444-4444-444444444444');
    expect(url?.searchParams.get('assigneeId')).toBe('55555555-5555-5555-5555-555555555555');
    expect(url?.searchParams.get('subject')).toBe('short');
    expect(url?.searchParams.get('page')).toBe('2');
    expect(url?.searchParams.get('pageSize')).toBe('10');
  });
});

describe('single-resource endpoints', () => {
  it('substitutes path parameters and unwraps the envelope', async () => {
    const harness = createHarness(() => jsonResponse({ data: { id: 'p-1', name: 'Dolo 650mg' } }));
    const product = await createCatalogApi(harness.client).getById('p-1');

    expect(product).toEqual({ id: 'p-1', name: 'Dolo 650mg' });
    expect(harness.requests[0]?.url.pathname).toBe('/api/v1/catalog/products/p-1');
  });

  it('sends the Idempotency-Key on every unsafe mutation that requires one', async () => {
    const mutations: ReadonlyArray<{
      readonly name: string;
      readonly path: string;
      readonly call: (client: MediChainClient) => Promise<unknown>;
    }> = [
      {
        name: 'catalog.create',
        path: '/api/v1/catalog/products',
        call: (c) => createCatalogApi(c).create({ name: 'Dolo', schedule: 'OTC', price: 10 }, 'idem-c'),
      },
      {
        name: 'orders.place',
        path: '/api/v1/orders',
        call: (c) => createOrdersApi(c).place({}, 'idem-o'),
      },
      {
        name: 'invoices.issue',
        path: '/api/v1/invoices/issue',
        call: (c) => createInvoicesApi(c).issue({ orderId: 'o-1', roundToWholeRupee: true }, 'idem-i'),
      },
      {
        name: 'invoices.issuePartial',
        path: '/api/v1/invoices/issue',
        call: (c) =>
          createInvoicesApi(c).issue(
            {
              orderId: 'o-1',
              shipmentId: 's-1',
              lines: [{ productId: 'p-1', quantity: '3' }],
            },
            'idem-p',
          ),
      },
      {
        name: 'payments.createIntent',
        path: '/api/v1/payments/intents',
        call: (c) => createPaymentsApi(c).createIntent({ orderId: 'o-1' }, 'idem-p'),
      },
    ];

    for (const mutation of mutations) {
      const harness = createHarness(() => jsonResponse({ data: { id: 'created' } }));
      await mutation.call(harness.client);

      const request = harness.requests[0];
      expect(request?.method).toBe('POST');
      expect(request?.url.pathname).toBe(mutation.path);
      expect(request?.headers.get('idempotency-key')).toMatch(/^idem-[coipr]$/);
    }
  });

  it('maps a 404 problem to ApiError, not a blank screen', async () => {
    const problem = problemResponse({
      type: 'https://errors.medichain.test/problems/not_found',
      title: 'Not found',
      status: 404,
      detail: 'No such invoice.',
    });
    const harness = createHarness(() => problem.clone());

    const error = await createInvoicesApi(harness.client)
      .getById('missing')
      .catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).code).toBe('NOT_FOUND');
  });
});

describe('reports.summary', () => {
  it('unwraps the summary from the envelope and serialises the date window', async () => {
    const harness = createHarness(() =>
      jsonResponse({ data: { period: { from: null, to: null }, orders: { total: 0 } } }),
    );
    const summary = await createReportsApi(harness.client).summary({
      from: '2026-12-01T00:00:00.000Z',
      to: '2026-12-31T23:59:59.999Z',
    });

    expect(summary).toEqual({ period: { from: null, to: null }, orders: { total: 0 } });
    const request = harness.requests[0];
    expect(request?.method).toBe('GET');
    expect(request?.url.pathname).toBe('/api/v1/reports/summary');
    expect(request?.url.searchParams.get('from')).toBe('2026-12-01T00:00:00.000Z');
    expect(request?.url.searchParams.get('to')).toBe('2026-12-31T23:59:59.999Z');
  });
});

describe('reports.gstr1', () => {
  it('unwraps the section and its reconciliation, keeping the date window', async () => {
    const reconciliation = {
      invoiceCount: 1,
      rowCount: 1,
      taxable: { gstr1: '100.00', register: '100.00', difference: '0.00', matches: true },
      totalTax: { gstr1: '12.00', register: '12.00', difference: '0.00', matches: true },
      invoiceValue: { gstr1: '112.00', register: '112.00', difference: '0.00', matches: true },
      missingGstinCount: 0,
      balanced: true,
    };
    const harness = createHarness(() =>
      jsonResponse({
        data: { period: { from: null, to: null }, rows: [], reconciliation },
      }),
    );

    const report = await createReportsApi(harness.client).gstr1({
      from: '2026-12-01T00:00:00.000Z',
    });

    expect(report.reconciliation.balanced).toBe(true);
    expect(harness.requests[0]?.method).toBe('GET');
    expect(harness.requests[0]?.url.pathname).toBe('/api/v1/reports/gstr1');
    expect(harness.requests[0]?.url.searchParams.get('from')).toBe('2026-12-01T00:00:00.000Z');
  });

  it('reads the CSV body as text', async () => {
    const csv = '"recipient_gstin","invoice_number"\n"27AAAAA0000A1Z5","INV/1"\n';
    const harness = createHarness(
      () =>
        new Response(csv, {
          status: 200,
          headers: { 'content-type': 'text/csv; charset=utf-8' },
        }),
    );

    const body = await createReportsApi(harness.client).exportGstr1();

    expect(body).toBe(csv);
    expect(harness.requests[0]?.url.pathname).toBe('/api/v1/reports/gstr1/export');
  });
});

describe('reports.payment reconciliation', () => {
  it('unwraps the report and keeps the date window', async () => {
    const summary = {
      capturedTotal: '100.00',
      invoicedTotal: '100.00',
      netDifference: '0.00',
      matchedOrderCount: 1,
      differenceCount: 0,
      balanced: true,
      orderCount: 1,
    };
    const harness = createHarness(() =>
      jsonResponse({ data: { period: { from: null, to: null }, rows: [], summary } }),
    );

    const report = await createReportsApi(harness.client).reconciliation({
      to: '2026-12-04T23:59:59.999Z',
    });

    expect(report.summary.balanced).toBe(true);
    expect(harness.requests[0]?.url.pathname).toBe('/api/v1/reports/payment-reconciliation');
    expect(harness.requests[0]?.url.searchParams.get('to')).toBe('2026-12-04T23:59:59.999Z');
  });

  it('reads the unexplained rows as CSV text', async () => {
    const csv = '"order_id","type","difference"\n"o-1","amount_mismatch","1.00"\n';
    const harness = createHarness(
      () =>
        new Response(csv, {
          status: 200,
          headers: { 'content-type': 'text/csv; charset=utf-8' },
        }),
    );

    const body = await createReportsApi(harness.client).exportReconciliation();

    expect(body).toBe(csv);
    expect(harness.requests[0]?.url.pathname).toBe(
      '/api/v1/reports/payment-reconciliation/export',
    );
  });
});

describe('pricing.simulate', () => {
  it('posts the lines and unwraps the result', async () => {
    const harness = createHarness(() =>
      jsonResponse({
        data: { lines: [], subtotal: '0.00', totalDiscount: '0.00', grandTotal: '0.00' },
      }),
    );
    const result = await createPricingApi(harness.client).simulate({
      organisationId: '22222222-2222-2222-2222-222222222222',
      lines: [{ productId: 'p-1', quantity: '10', baseUnitPrice: '12.50' }],
    });

    expect(result.grandTotal).toBe('0.00');
    const request = harness.requests[0];
    expect(request?.method).toBe('POST');
    expect(request?.url.pathname).toBe('/api/v1/pricing/simulate');
    expect(JSON.parse(request?.body ?? '{}')).toMatchObject({
      organisationId: '22222222-2222-2222-2222-222222222222',
    });
  });
});

describe('prescriptions.verify', () => {
  it('posts the decision to the right path and unwraps the id', async () => {
    const harness = createHarness(() => jsonResponse({ data: { id: 'rx-1' } }));
    const result = await createPrescriptionsApi(harness.client).verify('rx-1', {
      decision: 'REJECT',
      reason: 'Illegible handwriting',
    });

    expect(result).toEqual({ id: 'rx-1' });
    expect(harness.requests[0]?.method).toBe('POST');
    expect(harness.requests[0]?.url.pathname).toBe('/api/v1/prescriptions/rx-1/verify');
    expect(JSON.parse(harness.requests[0]?.body ?? '{}')).toMatchObject({
      decision: 'REJECT',
      reason: 'Illegible handwriting',
    });
  });
});

describe('prescriptions.extractOcr', () => {
  it('posts the document to the OCR path and returns review-only fields', async () => {
    const extraction = {
      prescriptionId: 'rx-1',
      fields: [
        { name: 'doctorName', value: 'Dr A', confidence: 0.9, reviewRequired: true },
        { name: 'medicines', value: ['Paracetamol 500mg'], confidence: 0.8, reviewRequired: true },
      ],
      rawText: 'Dr A. Paracetamol 500mg.',
      overallConfidence: 0.85,
      reviewRequired: true,
      autoApplied: false,
      usage: {
        provider: 'openai',
        model: 'gpt-4o-mini',
        tokensUsed: 120,
        tokensCost: 0.5,
        latencyMs: 900,
        timestamp: '2026-06-01T00:00:00Z',
      },
    };
    const harness = createHarness(() => jsonResponse({ data: extraction }));

    const result = await createPrescriptionsApi(harness.client).extractOcr('rx-1', {
      documentBase64: 'aGVsbG8=',
      mimeType: 'image/jpeg',
    });

    expect(result).toEqual(extraction);
    expect(harness.requests[0]?.method).toBe('POST');
    expect(harness.requests[0]?.url.pathname).toBe('/api/v1/prescriptions/rx-1/ocr');
    expect(JSON.parse(harness.requests[0]?.body ?? '{}')).toMatchObject({
      documentBase64: 'aGVsbG8=',
      mimeType: 'image/jpeg',
    });
  });
});

describe('admin AI configuration', () => {
  const config = {
    enabled: true,
    defaultProvider: 'openai',
    defaultModel: 'gpt-4o-mini',
    timeoutMs: 30000,
    maxRetries: 2,
    monthlyBudgetUsd: 200,
    features: {
      prescriptionOcr: true,
      semanticSearch: false,
      demandForecast: false,
      descriptionEnrich: false,
    },
    providers: [
      {
        provider: 'openai',
        isDefault: true,
        hasKey: true,
        keyFingerprint: '0123456789ab',
        baseUrl: null,
      },
    ],
  };

  it('reads the config and never receives a provider key', async () => {
    const harness = createHarness(() => jsonResponse({ data: config }));

    const result = await createAdminAiApi(harness.client).getConfig();

    expect(result).toEqual(config);
    expect(JSON.stringify(result)).not.toContain('apiKey');
    expect(harness.requests[0]?.method).toBe('GET');
    expect(harness.requests[0]?.url.pathname).toBe('/api/v1/admin/ai/config');
  });

  it('sends a partial config update', async () => {
    const harness = createHarness(() => jsonResponse({ data: config }));
    await createAdminAiApi(harness.client).updateConfig({
      monthlyBudgetUsd: 125,
      features: { semanticSearch: true },
    });

    expect(harness.requests[0]?.method).toBe('PUT');
    expect(harness.requests[0]?.url.pathname).toBe('/api/v1/admin/ai/config');
    expect(JSON.parse(harness.requests[0]?.body ?? '{}')).toEqual({
      monthlyBudgetUsd: 125,
      features: { semanticSearch: true },
    });
  });

  it('lists providers with capabilities and session usage', async () => {
    const providers = [
      {
        ...config.providers[0],
        registered: true,
        enabled: true,
        capabilities: ['chat', 'vision', 'embedding'],
        model: 'gpt-4o-mini',
        callsThisSession: 3,
        spendThisSession: 12.5,
        lastCallAt: '2026-06-01T00:00:00Z',
      },
    ];
    const harness = createHarness(() => jsonResponse({ data: providers }));

    const result = await createAdminAiApi(harness.client).listProviders();

    expect(result).toEqual(providers);
    expect(harness.requests[0]?.url.pathname).toBe('/api/v1/admin/ai/providers');
  });

  it('sets a provider key on the provider path', async () => {
    const harness = createHarness(() => jsonResponse({ data: config }));

    await createAdminAiApi(harness.client).setKey('custom', {
      apiKey: 'sk-new',
      baseUrl: 'https://llm.example.test/v1',
    });

    expect(harness.requests[0]?.method).toBe('PUT');
    expect(harness.requests[0]?.url.pathname).toBe('/api/v1/admin/ai/providers/custom/key');
    expect(JSON.parse(harness.requests[0]?.body ?? '{}')).toEqual({
      apiKey: 'sk-new',
      baseUrl: 'https://llm.example.test/v1',
    });
  });

  it('clears a provider key through a 204 response', async () => {
    const harness = createHarness(() => emptyResponse());

    await expect(createAdminAiApi(harness.client).clearKey('custom')).resolves.toBeUndefined();

    expect(harness.requests[0]?.method).toBe('DELETE');
    expect(harness.requests[0]?.url.pathname).toBe('/api/v1/admin/ai/providers/custom/key');
  });

  it('reads token, cost and latency usage', async () => {
    const usage = {
      byFeature: [
        {
          feature: 'prescription_ocr',
          calls: 3,
          failures: 1,
          tokensUsed: 900,
          tokensCost: 12.5,
          averageLatencyMs: 880,
          lastCalledAt: '2026-06-01T00:00:00Z',
        },
      ],
      providers: [
        {
          provider: 'openai',
          model: 'gpt-4o-mini',
          callsThisSession: 3,
          spendThisSession: 12.5,
          lastCallAt: '2026-06-01T00:00:00Z',
        },
      ],
    };
    const harness = createHarness(() => jsonResponse({ data: usage }));

    const result = await createAdminAiApi(harness.client).getUsage();

    expect(result).toEqual(usage);
    expect(harness.requests[0]?.url.pathname).toBe('/api/v1/admin/ai/usage');
  });
});

describe('payments', () => {
  it('sends the signature and provider headers and reads the raw webhook acknowledgement', async () => {
    const harness = createHarness(() =>
      jsonResponse({ received: true, duplicate: true }),
    );

    const result = await createPaymentsApi(harness.client).submitWebhook(
      { eventId: 'evt_1', paymentId: 'p-1', type: 'CAPTURED' },
      'signed',
      'mock',
    );

    expect(result).toEqual({ received: true, duplicate: true });
    const request = harness.requests[0];
    expect(request?.method).toBe('POST');
    expect(request?.url.pathname).toBe('/api/v1/payments/webhooks');
    expect(request?.headers.get('x-payment-signature')).toBe('signed');
    expect(request?.headers.get('x-payment-provider')).toBe('mock');
    // The webhook route is @RawResponse(): there is no `{ data }` envelope to unwrap.
    expect(JSON.parse(request?.body ?? '{}')).toEqual({
      eventId: 'evt_1',
      paymentId: 'p-1',
      type: 'CAPTURED',
    });
  });

  it('unwraps a payment summary and substitutes the path id', async () => {
    const harness = createHarness(() =>
      jsonResponse({ data: { id: 'pay-1', amount: '236.00', status: 'CAPTURED' } }),
    );

    const payment = await createPaymentsApi(harness.client).getById('pay-1');

    expect(payment).toEqual({ id: 'pay-1', amount: '236.00', status: 'CAPTURED' });
    expect(harness.requests[0]?.url.pathname).toBe('/api/v1/payments/pay-1');
  });
});

describe('catalogue categories', () => {
  it('lists categories with the search and page', async () => {
    const harness = createHarness(() => jsonResponse(pageBody()));
    await createCatalogApi(harness.client).listCategories({ search: 'analg', page: 2, pageSize: 10 });

    const url = harness.requests[0]?.url;
    expect(url?.pathname).toBe('/api/v1/catalog/categories');
    expect(url?.searchParams.get('search')).toBe('analg');
    expect(url?.searchParams.get('page')).toBe('2');
  });

  it('creates and updates a category', async () => {
    const harness = createHarness(() => jsonResponse({ data: { id: 'c-1', name: 'Analgesics' } }));
    const api = createCatalogApi(harness.client);

    await api.createCategory({ name: 'Analgesics', description: 'Pain relief' });
    expect(harness.requests[0]?.method).toBe('POST');
    expect(harness.requests[0]?.url.pathname).toBe('/api/v1/catalog/categories');
    expect(JSON.parse(harness.requests[0]?.body ?? '{}')).toEqual({
      name: 'Analgesics',
      description: 'Pain relief',
    });

    await api.updateCategory('c-1', { name: 'Pain relief' });
    expect(harness.requests[1]?.method).toBe('PATCH');
    expect(harness.requests[1]?.url.pathname).toBe('/api/v1/catalog/categories/c-1');
  });

  it('deletes a category', async () => {
    const harness = createHarness(() => jsonResponse({ data: { id: 'c-1' } }));
    await createCatalogApi(harness.client).deleteCategory('c-1');

    expect(harness.requests[0]?.method).toBe('DELETE');
    expect(harness.requests[0]?.url.pathname).toBe('/api/v1/catalog/categories/c-1');
  });

  it('sends the category filter with the product list', async () => {
    const harness = createHarness(() => jsonResponse(pageBody()));
    await createCatalogApi(harness.client).list({ categoryId: 'c-1' });

    expect(harness.requests[0]?.url.searchParams.get('categoryId')).toBe('c-1');
  });
});

describe('catalogue import', () => {
  it('POSTs the CSV and dry-run flag and unwraps the result', async () => {
    const harness = createHarness(() =>
      jsonResponse({ data: { dryRun: true, totalRows: 2, validRows: 2, created: 0, errors: [] } }),
    );
    const result = await createCatalogApi(harness.client).importProducts({
      csv: 'name,schedule,price\nDolo,OTC,30',
      dryRun: true,
    });

    expect(result).toMatchObject({ dryRun: true, totalRows: 2, created: 0 });
    expect(harness.requests[0]?.method).toBe('POST');
    expect(harness.requests[0]?.url.pathname).toBe('/api/v1/catalog/products/import');
    expect(JSON.parse(harness.requests[0]?.body ?? '{}')).toEqual({
      csv: 'name,schedule,price\nDolo,OTC,30',
      dryRun: true,
    });
  });
});

describe('reports export', () => {
  it('reads the CSV body as text and keeps the query window', async () => {
    const csv = 'metric,value\n"orders.total","3"\n';
    const harness = createHarness(
      () =>
        new Response(csv, {
          status: 200,
          headers: { 'content-type': 'text/csv; charset=utf-8' },
        }),
    );

    const body = await createReportsApi(harness.client).exportCsv({
      from: '2026-12-01T00:00:00.000Z',
    });

    expect(body).toBe(csv);
    expect(harness.requests[0]?.method).toBe('GET');
    expect(harness.requests[0]?.url.pathname).toBe('/api/v1/reports/summary/export');
    expect(harness.requests[0]?.url.searchParams.get('from')).toBe('2026-12-01T00:00:00.000Z');
  });
});

describe('returns writes', () => {
  it('POSTs an approval with its optional reason', async () => {
    const harness = createHarness(() => jsonResponse({ data: { id: 'r-1', status: 'APPROVED' } }));
    const request = await createReturnsApi(harness.client).approve('r-1', 'within window');

    expect(request).toEqual({ id: 'r-1', status: 'APPROVED' });
    expect(harness.requests[0]?.method).toBe('POST');
    expect(harness.requests[0]?.url.pathname).toBe('/api/v1/returns/r-1/approve');
    expect(JSON.parse(harness.requests[0]?.body ?? '{}')).toEqual({ reason: 'within window' });
  });

  it('POSTs a rejection with its reason', async () => {
    const harness = createHarness(() => jsonResponse({ data: { id: 'r-1', status: 'REJECTED' } }));
    await createReturnsApi(harness.client).reject('r-1', 'outside window');

    expect(harness.requests[0]?.method).toBe('POST');
    expect(harness.requests[0]?.url.pathname).toBe('/api/v1/returns/r-1/reject');
    expect(JSON.parse(harness.requests[0]?.body ?? '{}')).toEqual({ reason: 'outside window' });
  });
});

describe('returns lifecycle', () => {
  it('reads a return detail with its lines', async () => {
    const harness = createHarness(() =>
      jsonResponse({ data: { id: 'r-1', status: 'RECEIVED', lines: [] } }),
    );
    const detail = await createReturnsApi(harness.client).getById('r-1');

    expect(detail).toEqual({ id: 'r-1', status: 'RECEIVED', lines: [] });
    expect(harness.requests[0]?.method).toBe('GET');
    expect(harness.requests[0]?.url.pathname).toBe('/api/v1/returns/r-1');
  });

  it('raises a return with its lines and an Idempotency-Key', async () => {
    const harness = createHarness(() => jsonResponse({ data: { id: 'r-1' } }));
    await createReturnsApi(harness.client).raise(
      {
        orderId: 'o-1',
        reason: 'DAMAGED',
        lines: [{ productId: 'p-1', quantity: '2' }],
      },
      'idem-r',
    );

    expect(harness.requests[0]?.method).toBe('POST');
    expect(harness.requests[0]?.url.pathname).toBe('/api/v1/returns');
    expect(harness.requests[0]?.headers.get('idempotency-key')).toBe('idem-r');
    expect(JSON.parse(harness.requests[0]?.body ?? '{}')).toEqual({
      orderId: 'o-1',
      reason: 'DAMAGED',
      lines: [{ productId: 'p-1', quantity: '2' }],
    });
  });

  it('receives goods into a warehouse with an Idempotency-Key', async () => {
    const harness = createHarness(() => jsonResponse({ data: { id: 'r-1', status: 'RECEIVED' } }));
    await createReturnsApi(harness.client).receive('r-1', { warehouseId: 'WH-1' }, 'idem-rv');

    expect(harness.requests[0]?.method).toBe('POST');
    expect(harness.requests[0]?.url.pathname).toBe('/api/v1/returns/r-1/receive');
    expect(harness.requests[0]?.headers.get('idempotency-key')).toBe('idem-rv');
    expect(JSON.parse(harness.requests[0]?.body ?? '{}')).toEqual({ warehouseId: 'WH-1' });
  });

  it('issues the credit note with a rounding choice and an Idempotency-Key', async () => {
    const harness = createHarness(() => jsonResponse({ data: { id: 'r-1', status: 'CREDITED' } }));
    await createReturnsApi(harness.client).issueCreditNote(
      'r-1',
      { roundToWholeRupee: false },
      'idem-cn',
    );

    expect(harness.requests[0]?.method).toBe('POST');
    expect(harness.requests[0]?.url.pathname).toBe('/api/v1/returns/r-1/credit-note');
    expect(harness.requests[0]?.headers.get('idempotency-key')).toBe('idem-cn');
    expect(JSON.parse(harness.requests[0]?.body ?? '{}')).toEqual({ roundToWholeRupee: false });
  });
});

describe('logistics writes', () => {
  it('POSTs a new shipment and unwraps it', async () => {
    const harness = createHarness(() => jsonResponse({ data: { id: 's-1', status: 'CREATED' } }));
    const shipment = await createLogisticsApi(harness.client).create({
      orderId: 'o-1',
      transporterName: 'BlueDart',
    });

    expect(shipment).toEqual({ id: 's-1', status: 'CREATED' });
    expect(harness.requests[0]?.method).toBe('POST');
    expect(harness.requests[0]?.url.pathname).toBe('/api/v1/logistics/shipments');
    expect(JSON.parse(harness.requests[0]?.body ?? '{}')).toEqual({
      orderId: 'o-1',
      transporterName: 'BlueDart',
    });
  });

  it('POSTs a dispatch with tracking details and the source warehouse', async () => {
    const harness = createHarness(() => jsonResponse({ data: { id: 's-1', status: 'DISPATCHED' } }));
    await createLogisticsApi(harness.client).dispatch('s-1', {
      warehouseId: 'WH-1',
      trackingNumber: 'AWB1',
    });

    expect(harness.requests[0]?.method).toBe('POST');
    expect(harness.requests[0]?.url.pathname).toBe('/api/v1/logistics/shipments/s-1/dispatch');
    expect(JSON.parse(harness.requests[0]?.body ?? '{}')).toEqual({
      warehouseId: 'WH-1',
      trackingNumber: 'AWB1',
    });
  });

  it('sends shipment lines on create', async () => {
    const harness = createHarness(() => jsonResponse({ data: { id: 's-1', status: 'CREATED' } }));
    await createLogisticsApi(harness.client).create({
      orderId: 'o-1',
      lines: [{ productId: 'p-1', quantity: '2' }],
    });

    expect(JSON.parse(harness.requests[0]?.body ?? '{}')).toEqual({
      orderId: 'o-1',
      lines: [{ productId: 'p-1', quantity: '2' }],
    });
  });

  it('POSTs a status change with a failure reason', async () => {
    const harness = createHarness(() =>
      jsonResponse({ data: { id: 's-1', status: 'DELIVERY_FAILED' } }),
    );
    await createLogisticsApi(harness.client).changeStatus('s-1', 'DELIVERY_FAILED', 'refused');

    expect(harness.requests[0]?.method).toBe('POST');
    expect(harness.requests[0]?.url.pathname).toBe('/api/v1/logistics/shipments/s-1/status');
    expect(JSON.parse(harness.requests[0]?.body ?? '{}')).toEqual({
      status: 'DELIVERY_FAILED',
      failureReason: 'refused',
    });
  });

  it('POSTs an e-way bill generation with no body and unwraps the shipment', async () => {
    const harness = createHarness(() =>
      jsonResponse({ data: { id: 's-1', ewbNumber: '123456789012' } }),
    );
    const result = await createLogisticsApi(harness.client).generateEwayBill('s-1');

    expect(result).toEqual({ id: 's-1', ewbNumber: '123456789012' });
    expect(harness.requests[0]?.method).toBe('POST');
    expect(harness.requests[0]?.url.pathname).toBe('/api/v1/logistics/shipments/s-1/eway-bill');
    expect(harness.requests[0]?.body ?? '').toBe('');
  });

  it('POSTs POD capture with the receiver and notes', async () => {
    const harness = createHarness(() =>
      jsonResponse({ data: { id: 's-1', podReceivedBy: 'R. Sharma' } }),
    );
    await createLogisticsApi(harness.client).recordPod('s-1', {
      receivedBy: 'R. Sharma',
      notes: 'Seal intact',
    });

    expect(harness.requests[0]?.method).toBe('POST');
    expect(harness.requests[0]?.url.pathname).toBe('/api/v1/logistics/shipments/s-1/pod');
    expect(JSON.parse(harness.requests[0]?.body ?? '{}')).toEqual({
      receivedBy: 'R. Sharma',
      notes: 'Seal intact',
    });
  });
});

describe('support conversation', () => {
  it('raises a ticket for the caller organisation', async () => {
    const harness = createHarness(() => jsonResponse({ data: { id: 't-1', status: 'OPEN' } }));
    const ticket = await createSupportApi(harness.client).raise({
      subject: 'Short delivery',
      category: 'DELIVERY',
    });

    expect(ticket).toEqual({ id: 't-1', status: 'OPEN' });
    expect(harness.requests[0]?.method).toBe('POST');
    expect(harness.requests[0]?.url.pathname).toBe('/api/v1/support/tickets');
    expect(JSON.parse(harness.requests[0]?.body ?? '{}')).toEqual({
      subject: 'Short delivery',
      category: 'DELIVERY',
    });
  });

  it('lists the caller organisation tickets', async () => {
    const harness = createHarness(() => jsonResponse(pageBody()));
    await createSupportApi(harness.client).listMine({ status: 'OPEN', page: 2, pageSize: 10 });

    const url = harness.requests[0]?.url;
    expect(url?.pathname).toBe('/api/v1/support/tickets/mine');
    expect(url?.searchParams.get('status')).toBe('OPEN');
    expect(url?.searchParams.get('page')).toBe('2');
  });

  it('reads a buyer thread and posts a buyer reply', async () => {
    const harness = createHarness(() =>
      jsonResponse({ data: { ticket: { id: 't-1' }, messages: [] } }),
    );
    const api = createSupportApi(harness.client);

    await api.getMyThread('t-1');
    expect(harness.requests[0]?.url.pathname).toBe('/api/v1/support/tickets/mine/t-1');

    await api.replyToMine('t-1', 'Still broken');
    expect(harness.requests[1]?.method).toBe('POST');
    expect(harness.requests[1]?.url.pathname).toBe('/api/v1/support/tickets/mine/t-1/messages');
    expect(JSON.parse(harness.requests[1]?.body ?? '{}')).toEqual({
      body: 'Still broken',
      internal: false,
    });
  });

  it('reads and replies to the staff thread with the internal flag', async () => {
    const harness = createHarness(() =>
      jsonResponse({ data: { ticket: { id: 't-1' }, messages: [] } }),
    );
    const api = createSupportApi(harness.client);

    await api.getThread('t-1');
    expect(harness.requests[0]?.url.pathname).toBe('/api/v1/support/tickets/t-1');

    await api.reply('t-1', 'Internal note', true);
    expect(harness.requests[1]?.url.pathname).toBe('/api/v1/support/tickets/t-1/messages');
    expect(JSON.parse(harness.requests[1]?.body ?? '{}')).toEqual({
      body: 'Internal note',
      internal: true,
    });
  });
});

describe('support writes', () => {
  it('POSTs an assignment and unwraps the ticket', async () => {
    const harness = createHarness(() => jsonResponse({ data: { id: 't-1', status: 'IN_PROGRESS' } }));
    const ticket = await createSupportApi(harness.client).assign('t-1', 'u-1');

    expect(ticket).toEqual({ id: 't-1', status: 'IN_PROGRESS' });
    expect(harness.requests[0]?.method).toBe('POST');
    expect(harness.requests[0]?.url.pathname).toBe('/api/v1/support/tickets/t-1/assign');
    expect(JSON.parse(harness.requests[0]?.body ?? '{}')).toEqual({ assigneeId: 'u-1' });
  });

  it('POSTs a status change with its note', async () => {
    const harness = createHarness(() => jsonResponse({ data: { id: 't-1', status: 'RESOLVED' } }));
    await createSupportApi(harness.client).changeStatus('t-1', 'RESOLVED', 'fixed');

    expect(harness.requests[0]?.method).toBe('POST');
    expect(harness.requests[0]?.url.pathname).toBe('/api/v1/support/tickets/t-1/status');
    expect(JSON.parse(harness.requests[0]?.body ?? '{}')).toEqual({
      status: 'RESOLVED',
      note: 'fixed',
    });
  });
});

describe('users and roles writes', () => {
  it('POSTs an invite with its roles and unwraps the created user', async () => {
    const harness = createHarness(() => jsonResponse({ data: { id: 'u-1', status: 'PENDING_VERIFICATION' } }));
    const user = await createUsersApi(harness.client).invite({
      email: 'asha@example.test',
      fullName: 'Asha Rao',
      roleIds: ['r-1', 'r-2'],
    });

    expect(user).toEqual({ id: 'u-1', status: 'PENDING_VERIFICATION' });
    expect(harness.requests[0]?.method).toBe('POST');
    expect(harness.requests[0]?.url.pathname).toBe('/api/v1/users/invite');
    expect(JSON.parse(harness.requests[0]?.body ?? '{}')).toEqual({
      email: 'asha@example.test',
      fullName: 'Asha Rao',
      roleIds: ['r-1', 'r-2'],
    });
  });

  it('POSTs a role grant and unwraps the user', async () => {
    const harness = createHarness(() => jsonResponse({ data: { id: 'u-1', roles: ['FINANCE'] } }));
    const user = await createUsersApi(harness.client).grantRole('u-1', 'r-1');

    expect(user).toEqual({ id: 'u-1', roles: ['FINANCE'] });
    expect(harness.requests[0]?.method).toBe('POST');
    expect(harness.requests[0]?.url.pathname).toBe('/api/v1/users/u-1/roles');
    expect(JSON.parse(harness.requests[0]?.body ?? '{}')).toEqual({ roleId: 'r-1' });
  });

  it('DELETEs a role grant and unwraps the user', async () => {
    const harness = createHarness(() => jsonResponse({ data: { id: 'u-1', roles: [] } }));
    await createUsersApi(harness.client).revokeRole('u-1', 'r-1');

    expect(harness.requests[0]?.method).toBe('DELETE');
    expect(harness.requests[0]?.url.pathname).toBe('/api/v1/users/u-1/roles/r-1');
  });

  it('POSTs a deactivation and unwraps the updated user', async () => {
    const harness = createHarness(() => jsonResponse({ data: { id: 'u-1', status: 'DEACTIVATED' } }));
    const user = await createUsersApi(harness.client).deactivate('u-1');

    expect(user).toEqual({ id: 'u-1', status: 'DEACTIVATED' });
    expect(harness.requests[0]?.method).toBe('POST');
    expect(harness.requests[0]?.url.pathname).toBe('/api/v1/users/u-1/deactivate');
  });

  it('POSTs a reactivation and unwraps the updated user', async () => {
    const harness = createHarness(() => jsonResponse({ data: { id: 'u-1', status: 'ACTIVE' } }));
    const user = await createUsersApi(harness.client).reactivate('u-1');

    expect(user).toEqual({ id: 'u-1', status: 'ACTIVE' });
    expect(harness.requests[0]?.method).toBe('POST');
    expect(harness.requests[0]?.url.pathname).toBe('/api/v1/users/u-1/reactivate');
  });

  it('POSTs a capability grant with the capability in the body', async () => {
    const harness = createHarness(() => jsonResponse({ data: { id: 'r-1', capabilities: ['report:read'] } }));
    const role = await createRolesApi(harness.client).grantCapability('r-1', 'report:read');

    expect(role).toEqual({ id: 'r-1', capabilities: ['report:read'] });
    expect(harness.requests[0]?.method).toBe('POST');
    expect(harness.requests[0]?.url.pathname).toBe('/api/v1/roles/r-1/capabilities');
    expect(JSON.parse(harness.requests[0]?.body ?? '{}')).toEqual({ capability: 'report:read' });
  });

  it('DELETEs a capability, encoding the colon in the path segment', async () => {
    const harness = createHarness(() => jsonResponse({ data: { id: 'r-1', capabilities: [] } }));
    await createRolesApi(harness.client).revokeCapability('r-1', 'report:read');

    expect(harness.requests[0]?.method).toBe('DELETE');
    expect(decodeURIComponent(harness.requests[0]?.url.pathname ?? '')).toBe(
      '/api/v1/roles/r-1/capabilities/report:read',
    );
  });
});

describe('invoices.downloadPdf', () => {
  const pdfBytes = '%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF';

  it('returns the response as a Blob, with bytes intact', async () => {
    const pdf = new Blob([pdfBytes], { type: 'application/pdf' });
    const harness = createHarness(
      () => new Response(pdf, { status: 200, headers: { 'content-type': 'application/pdf' } }),
    );

    const result = await createInvoicesApi(harness.client).downloadPdf('inv-1');

    expect(result).toBeInstanceOf(Blob);
    expect(result.type).toBe('application/pdf');
    expect(await result.text()).toBe(pdfBytes);
    expect(harness.requests[0]?.method).toBe('GET');
    expect(harness.requests[0]?.url.pathname).toBe('/api/v1/invoices/inv-1/pdf');
  });

  it('throws ApiError for a failed download rather than returning an error body as a PDF', async () => {
    const harness = createHarness(() =>
      problemResponse({
        type: 'https://errors.medichain.test/problems/not_found',
        title: 'Not found',
        status: 404,
        detail: 'No such invoice.',
      }),
    );

    const error = await createInvoicesApi(harness.client)
      .downloadPdf('missing')
      .catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).status).toBe(404);
    expect((error as ApiError).code).toBe('NOT_FOUND');
  });
});
