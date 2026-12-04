# 21 — Development Plan (Phase 3: Fulfilment & Finance)

> **Last updated:** 2026-12-04 · **Branch:** `main` (check `git log -1`) ·
> **Phase in flight:** Phase 3 — **five slices landed** (GSTR-1 `2be832d`,
> partial invoicing `bc82ce9`, e-way bill + ePOD `ba9e0af`, payment
> reconciliation `4275dad`); the rest not started or blocked.
>
> This is the working plan for Phase 3. [docs/05](05-phases-roadmap.md) holds the
> phase definition; [docs/00](00-project-status.md) holds what has actually been
> verified; [docs/20](20-shortfalls-and-estimates.md) holds estimates and
> blockers. Where this file and `docs/00` disagree, `docs/00` is more current.

## Goal

Goods leave the warehouse, invoices are legally valid, and money is reconciled.

## Exit criteria and where they stand

| # | Criterion | State |
|---|---|---|
| 1 | Full order lifecycle: order → dispatch → e-way bill → delivery → ePOD → invoice, complete audit trail | **done** — `ba9e0af` closes the last gap: one e-way bill and one POD per consignment, both audited and idempotent. Dispatch, delivery and order-status propagation landed earlier (`3493943`, `2070967`); invoicing is `bc82ce9`. |
| 2 | A partial dispatch produces two invoices whose totals equal the order total | **done, stated precisely** — `bc82ce9`. `order.total` is pre-tax, so the invoices' **taxable** values sum to it exactly; each invoice's own tax is internally consistent. The integration suite asserts both. |
| 3 | An accepted return produces a credit note that reverses the tax correctly | **done for the document** — `c5f7f3b`, reconciled to the paisa; posting to exposure/AR is not done |
| 4 | GSTR-1 export matches the invoice register to the paisa | **done** — `2be832d`; the export carries its own reconciliation |
| 5 | Reports run against a read replica; sales dashboard p95 < 2 s | **not started** — no replica exists |
| 6 | No report query appears in the primary's slow-query log | **not started** — needs 5 |
| 7 | Payment reconciliation runs nightly and reports zero unexplained differences | **done** — `4275dad`. A pure matcher reads `payment_event` (capture less completed refund), issued invoices less credit notes, grouped by order; three difference classes are reported to the paisa. A nightly advisory-locked pass audits one row per tenant; the DB-backed suite asserts zero for a matched pair and all three classes when injected. |

## Slices

### Landed

- [x] **P3.4 — Nightly payment reconciliation** (`4275dad`). No new table: the
  report is derived from `payment_event` (last `GATEWAY_CAPTURED` less last
  `REFUND_COMPLETED`) and the invoice register (issued invoices less issued
  credit notes), grouped by order. Three difference classes — payment without
  invoice, invoice without payment, amount mismatch — are reported to the paisa;
  matched orders are counted, not listed. `GET /reports/payment-reconciliation`
  and `/export` behind `report:read` / `report:export`, plus a reports-screen
  panel. The nightly pass runs under `withAdvisoryLock` and audits one row per
  tenant; the DB-backed suite caught an audit write outside the tenant context
  and that is fixed. **Not done:** posting differences to exposure/AR,
  partial-refund modelling, and a staging nightly run on a scheduler.
- [x] **P3.3 — E-way bill + ePOD** (`ba9e0af`). Six columns on `shipment` (no new
  table): `ewb_number`, `ewb_generated_at`, `ewb_valid_until`, `pod_received_by`,
  `pod_signed_at`, `pod_notes`. `POST /logistics/shipments/:id/eway-bill`
  (`logistics:write`) generates a 12-digit document for a consignment that has
  left the warehouse but is not delivered; `POST .../pod` captures the receiver
  on `DELIVERED`. Both lock the shipment, audit in-transaction and replay the
  existing document on a repeat call — one document per consignment, verified
  under a real two-call race against PostgreSQL. The number is a local stand-in
  for NIC's portal number and the window is one flat day from dispatch: the
  floor of the real distance-based rule, because no consignment carries a
  distance. Admin logistics panel captures and displays both. **Not done:** NIC
  integration, distance-based validity extensions, a GSTN filable EWB file.
- [x] **P3.2 — Partial invoicing** (`bc82ce9`). `IssueInvoiceDto.lines` makes an
  invoice partial; omitted, it bills whatever remains, so the original
  whole-order call is unchanged and still idempotent. `shipmentId` ties an
  invoice to a consignment and makes a re-issue replay it. `allocatePartialInvoice`
  is pure: each slice is proportional to what is still uninvoiced, the final
  slice takes the exact remainder, and the order discount is distributed over
  the whole order — so the invoices always sum to the order's post-discount
  taxable total. Already-invoiced quantities are read back from `invoice_line`;
  cancelled invoices release them. New `invoice.shipment_id` migration. The
  admin logistics screen bills a dispatched shipment's own lines. **Not done:**
  partial *dispatch notes* (the shipment's own paperwork), and per-invoice PDF
  tests with a discount split.
- [x] **P3.1 — GSTR-1 B2B export** (`2be832d`). `GET /reports/gstr1` and
  `/reports/gstr1/export` behind `report:read` / `report:export`. One 4A row per
  invoice × rate, built from `invoice_line`; the register side is summed from the
  invoice header, and the two are compared to the paisa. Round-off rides the last
  rate row; cancelled invoices are excluded; a buyer without a GSTIN is counted
  rather than blanked. Typed client + admin panel showing the reconciliation.
  **Deliberately not a GSTN upload file:** it covers section 4A, not the sections
  this system has no data for (exports, B2C small, credit/debit-note sections,
  amendments). The reconciliation is what makes the claim checkable.

### Next, in recommended order

- [x] **P3.6 — Buyer-visible shipment read model** (carried from B2). Tracking
  status, e-way bill and POD are now buyer-visible via a scope-by-principal route
  behind `LOGISTICS_READ`. Reuses `ShipmentQueryService` with `SHIPMENT_SUMMARY_SELECT`; the buyer storefront panel shows consignment status, 12-digit EWB number with one-day validity, and POD signature details. API client method `mine()`, storefront page at `/shipments`, following the `/orders` / `/returns` pattern. DB-backed integration suite asserts tenant isolation and document fields.
- [x] **P3.7 — Partial return receipt/inspection** (carried from B2). Accept
  fewer units than requested; needs a receive-quantity model on
  `return_request_line`. The admin returns screen and the buyer page already
  exist. Implementation: `receiveQuantity` field on `ReturnRequestLine`,
  per-line receive quantities in the `receive` API, and partial receipt
  logic that uses `receiveQuantity` when provided (defaults to full
  `quantity`). DB migration `20261204010000_receive_quantity` adds the
  column; integration suite asserts tenant isolation and receipt fields.
- [ ] **P3.5 — Credit ageing and statements.** Ageing buckets from
  `Organisation.currentExposure` and invoices; a statement export. **Prerequisite:**
  nothing currently maintains `currentExposure` — posting to it (orders,
  payments, credit notes) must land first or the ageing is fiction.
  **In progress:** exposure maintenance skeleton added in `return-admin.service.ts`;
  wiring `currentExposure` updates for credit notes pending.
### Blocked / not local

- **Read replica and p95 reporting** (criteria 5–6) need infrastructure, not code.
- **GSTN upload format** needs the sections above and a schema decision; do not
  emit a file that looks filable while omitting them.
- **GSTR-3B** depends on GSTR-1 plus the credit/debit-note sections.
- **GSTN upload format** needs the sections above and a schema decision; do not
  emit a file that looks filable while omitting them.
- **GSTR-3B** depends on GSTR-1 plus the credit/debit-note sections.

## Resume point

### Starting brief (written 2026-12-04, head `4275dad`)

Everything below is committed and pushed; the tree is clean. Pick up here.

**Where the code is.** Phase 3 lives in `backend/src/modules/reporting/` (GSTR-1:
`domain/gstr1.ts` + `application/gstr1.service.ts`; payment reconciliation:
`domain/payment-reconciliation.ts` pure matcher + `application/payment-reconciliation.service.ts`
with the advisory-locked nightly loop), `backend/src/modules/invoicing/`
(partial invoicing: `domain/partial-invoice.ts`, `issueFromOrder`),
`backend/src/modules/logistics/` (shipment lines, dispatch-with-stock,
e-way bill/POD in `application/shipment-admin.service.ts` and
`domain/eway-bill.ts`), and `backend/src/modules/orders/application/order-fulfilment.service.ts`.

**Next slice — P3.6 buyer-visible shipment read model.** Concretely:

1. `ShipmentQueryService` currently serves only the admin route behind
   `logistics:read`. A buyer route must scope by `organisationId` from the
   principal, never accept one from the query string, and expose only that
   organisation's shipments. Reuse `SHIPMENT_SUMMARY_SELECT` so the e-way bill
   and POD fields cannot drift between the two views.
2. Extend `LogisticsApi` in the api-client with the buyer method and add a
   storefront page (the website already has `/orders` and `/returns` as the
   pattern). Regenerate the contract and client after the backend build.
3. DB-backed spec: two organisations' shipments, assert the buyer sees only
   their own and that the read model carries `ewbNumber`, `ewbValidUntil` and
   the POD fields. Add the receipt to `docs/00`.

**Do not** start P3.5 (ageing) before exposure posting exists; it would report
zero for every organisation. **Do not** emit a GSTN upload file. P3.4's nightly
loop is a timer in the API process, not a deployed cron — a staging scheduler
run is still owed.

**Environment note.** There is no Docker daemon here, but a throwaway PostgreSQL
17 cluster works and was used for the 2026-12-04 receipt: `initdb`/`pg_ctl` from
`C:\Program Files\PostgreSQL\17\bin`, data dir under the approved temp folder,
start on a spare port with `-o "-p 55433"`, then set
`DATABASE_URL=postgresql://medichain@127.0.0.1:55433/medichain?schema=public`
and run `db:migrate` and `db:seed`. Redis is absent, so the four idempotency
cases in `test:all` fail locally and only there. Remember to `pg_ctl stop` when
done. (The `backend/.env` URL points at 55432, where no server is running — set
`DATABASE_URL` explicitly; real environment variables win over `.env` in the
test support loader.)

**Traps already hit, worth not repeating.** A Prisma promise handed back from
`asTenantUser`'s callback runs *after* the tenant scope exits — await inside the
callback. `invoice_line` is unique per `(invoice, product)`, so a fixture with
two rates on one invoice needs two products. A generated document number must be
computed **once** and reused for both the row and its audit metadata; drawing it
twice produces a trail that disagrees with the document. The EWB rule deliberately
uses a flat one-day window from dispatch (no distance is modelled anywhere) — do
not present it as a complete NIC calculation. A scheduled write with no HTTP
request has no ambient tenant: run the entire per-tenant pass (including its
audit row) inside one `requestContext.run`, or the scoping extension refuses it.
And when several workspaces changed, build the api-client **before** typechecking
a client of it — a parallel admin typecheck can otherwise read a stale `dist`.

1. **Check CI first, not this file.** Public run list:
   `https://api.github.com/repos/mdkhalid/ga_edif_pharma/actions/runs?per_page=5`;
   per-job: `https://api.github.com/repos/mdkhalid/ga_edif_pharma/commits/<sha>/check-runs`.
   The last observed run was 119 at docs head `f82da17` (including code head
   `4275dad`): *Tests + coverage*, *Build*, *Lint · Typecheck · Boundaries* and
   *Security scans* green; aggregate *CI complete* and the pre-existing mobile
   auth (A4) red. Run 118 at the code-only head was cancelled by the docs push.
   Do not inherit green from this file — check the newest run.
2. **Next task:** P3.6 buyer-visible shipment read model. It is the smallest
   remaining slice: a buyer-scoped read route reusing `ShipmentQueryService`,
   a typed client method and a storefront panel. Criteria 1, 2, 3, 4 and 7 now
   close with `ba9e0af`, `bc82ce9`, `c5f7f3b`, `2be832d` and `4275dad`.
3. **Gates for any slice:** `npm run build:shared`, backend build then
   `openapi:generate`, `api-client:generate`, typecheck/lint/build for affected
   workspaces, `check:module-boundaries`, and — for a DB-backed change — run
   `test:all` against a real Postgres before trusting it.
4. **Commit pattern:** code first, then docs with the real SHA, then the CI
   observation. Push after each.
